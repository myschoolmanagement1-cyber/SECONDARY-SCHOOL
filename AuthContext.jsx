import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabaseClient';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [formMasterClasses, setFormMasterClasses] = useState([]);
  const [teachingAssignments, setTeachingAssignments] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadUserContext = useCallback(async (userId) => {
    if (!userId || !supabase) {
      setProfile(null);
      setFormMasterClasses([]);
      setTeachingAssignments([]);
      return null;
    }

    const { data: prof, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error || !prof) {
      setProfile(null);
      setFormMasterClasses([]);
      setTeachingAssignments([]);
      return null;
    }

    setProfile(prof);

    // Load teacher / form master assignments if staff
    if (prof.role !== 'student' && prof.role !== 'super_admin') {
      const [{ data: fm }, { data: tsa }] = await Promise.all([
        supabase
          .from('form_master_assignments')
          .select('*, classes(id, name, category), academic_sessions(id, name, is_active)')
          .eq('teacher_id', userId),
        supabase
          .from('teacher_subject_assignments')
          .select('*, classes(id, name, category), subjects(id, name, code), academic_sessions(id, name, is_active)')
          .eq('teacher_id', userId),
      ]);
      setFormMasterClasses(fm || []);
      setTeachingAssignments(tsa || []);
    } else {
      setFormMasterClasses([]);
      setTeachingAssignments([]);
    }

    return prof;
  }, []);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;

    supabase.auth.getSession().then(async ({ data: { session: currentSession } }) => {
      if (!mounted) return;
      setSession(currentSession);
      if (currentSession?.user?.id) {
        await loadUserContext(currentSession.user.id);
      }
      if (mounted) setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      if (nextSession?.user?.id) {
        await loadUserContext(nextSession.user.id);
      } else {
        setProfile(null);
        setFormMasterClasses([]);
        setTeachingAssignments([]);
      }
      if (mounted) setLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadUserContext]);

  // Re-check the authoritative profile periodically so a suspended account
  // cannot continue using an old browser session indefinitely.
  useEffect(() => {
    if (!session?.user?.id || !supabase) return undefined;
    let cancelled = false;
    const checkStatus = async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('is_active,employment_status')
        .eq('id', session.user.id)
        .maybeSingle();
      if (cancelled || error) return;
      if (!data || !data.is_active || (data.employment_status && data.employment_status !== 'active')) {
        await supabase.auth.signOut();
        setSession(null); setProfile(null);
        setFormMasterClasses([]); setTeachingAssignments([]);
      }
    };
    const timer = window.setInterval(checkStatus, 30000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [session?.user?.id]);

  const signIn = async (email, password) => {
    if (!supabase) throw new Error('Supabase client is not initialized.');
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) throw error;
    if (data?.user?.id) {
      const prof = await loadUserContext(data.user.id);
      if (!prof) {
        await supabase.auth.signOut();
        throw new Error('User profile not found in database. Please contact the School Super Admin.');
      }
      if (!prof.is_active || prof.employment_status && prof.employment_status !== 'active') {
        await supabase.auth.signOut();
        throw new Error(
          prof.suspension_reason
            ? `Account Suspended/Deactivated: ${prof.suspension_reason}`
            : 'Your account is not active. Please contact the School Super Admin.'
        );
      }
    }
    return data;
  };

  const signOut = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setSession(null);
    setProfile(null);
    setFormMasterClasses([]);
    setTeachingAssignments([]);
  };

  const refreshProfile = async () => {
    if (session?.user?.id) {
      await loadUserContext(session.user.id);
    }
  };

  const completeFirstLoginPasswordChange = async (newPassword) => {
    if (!supabase || !session?.user?.id) {
      throw new Error('No active session.');
    }
    const { error: authErr } = await supabase.auth.updateUser({ password: newPassword });
    if (authErr) throw authErr;

    const { error: profErr } = await supabase
      .from('profiles')
      .update({ must_change_password: false, updated_at: new Date().toISOString() })
      .eq('id', session.user.id);
    if (profErr) throw profErr;

    await refreshProfile();
  };

  // Compute all effective roles for multi-role support
  const roles = React.useMemo(() => {
    if (!profile) return [];
    const set = new Set([profile.role, ...(profile.secondary_roles || [])]);
    if (formMasterClasses.length > 0 || teachingAssignments.length > 0) {
      set.add('teacher');
    }
    return Array.from(set).filter(Boolean);
  }, [profile, formMasterClasses, teachingAssignments]);

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user || null,
        profile,
        role: profile?.role || null,
        roles,
        formMasterClasses,
        teachingAssignments,
        mustChangePassword: Boolean(profile?.must_change_password),
        loading,
        signIn,
        signOut,
        refreshProfile,
        completeFirstLoginPasswordChange,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
