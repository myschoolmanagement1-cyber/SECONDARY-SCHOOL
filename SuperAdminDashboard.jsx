import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Crown, RefreshCw, ShieldCheck, UserCog, Users } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import { useAuth } from '../../contexts/AuthContext';

const STATUS_LABELS = {
  active: 'Active', suspended: 'Suspended', on_leave: 'On leave', terminated: 'Terminated',
};

export default function SuperAdminDashboard() {
  const { profile } = useAuth();
  const [staff, setStaff] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true); setError('');
    const [staffResult, historyResult] = await Promise.all([
      supabase.from('profiles').select('id,full_name,email,phone,role,secondary_roles,staff_id,designation,is_active,employment_status,employment_status_reason,created_at').order('full_name'),
      supabase.from('principal_appointments').select('id,principal_id,appointed_by,appointed_at,ended_at,end_reason,notes,principal:profiles!principal_appointments_principal_id_fkey(full_name,email),appointed_by_profile:profiles!principal_appointments_appointed_by_fkey(full_name)').order('appointed_at',{ascending:false}).limit(12),
    ]);
    if (staffResult.error) setError(staffResult.error.message);
    else setStaff(staffResult.data || []);
    if (!historyResult.error) setAppointments(historyResult.data || []);
    setLoading(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const currentPrincipal = staff.find((person) => person.role === 'principal');
  const staffList = useMemo(() => staff.filter((person) => person.id !== profile?.id && person.role !== 'student' && person.role !== 'super_admin' && `${person.full_name} ${person.email || ''} ${person.staff_id || ''}`.toLowerCase().includes(search.toLowerCase())), [staff, profile, search]);

  const changeStatus = async (person, status) => {
    const reason = status === 'active' ? null : window.prompt(`Reason for setting ${person.full_name} to ${STATUS_LABELS[status]} (optional):`);
    if (status !== 'active' && reason === null) return;
    setBusyId(person.id); setError(''); setNotice('');
    const { error: rpcError } = await supabase.rpc('super_admin_set_staff_status', {
      p_staff_id: person.id, p_status: status, p_reason: reason,
    });
    if (rpcError) setError(rpcError.message);
    else { setNotice(`${person.full_name}'s employment status is now ${STATUS_LABELS[status]}.`); await loadData(); }
    setBusyId('');
  };

  const appointPrincipal = async (person) => {
    const confirmed = window.confirm(`Appoint ${person.full_name} as the school's Principal? The current Principal will lose Principal authority.`);
    if (!confirmed) return;
    setBusyId(person.id); setError(''); setNotice('');
    const { error: rpcError } = await supabase.rpc('super_admin_appoint_principal', {
      p_staff_id: person.id, p_notes: 'Appointment made from Super Admin dashboard',
    });
    if (rpcError) setError(rpcError.message);
    else { setNotice(`${person.full_name} has been appointed Principal.`); await loadData(); }
    setBusyId('');
  };

  const cards = [
    { label: 'Total accounts', value: staff.length, icon: Users },
    { label: 'Active staff', value: staff.filter((p) => p.role !== 'student' && p.employment_status === 'active').length, icon: CheckCircle2 },
    { label: 'Current Principal', value: currentPrincipal?.full_name || 'Not appointed', icon: Crown },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-primary"><ShieldCheck className="w-5 h-5"/><span className="text-xs font-bold uppercase tracking-wider">School ownership</span></div>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">Super Admin Dashboard</h1>
          <p className="text-sm text-slate-500 mt-1">Welcome, {profile?.full_name}. Manage school leadership and staff employment.</p>
        </div>
        <button onClick={loadData} className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border bg-white text-sm font-semibold"><RefreshCw className="w-4 h-4"/>Refresh</button>
      </div>

      {error && <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-sm text-red-700 flex gap-2"><AlertCircle className="w-4 h-4 shrink-0 mt-0.5"/>{error}</div>}
      {notice && <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-sm text-emerald-800">{notice}</div>}

      <div className="grid sm:grid-cols-3 gap-4">
        {cards.map(({label,value,icon:Icon}) => <div key={label} className="bg-white border rounded-xl p-5"><div className="flex items-center justify-between text-slate-500 text-sm"><span>{label}</span><Icon className="w-5 h-5 text-primary"/></div><div className="mt-3 text-2xl font-bold text-slate-900">{value}</div></div>)}
      </div>

      <section className="bg-white border rounded-xl overflow-hidden">
        <div className="p-5 border-b flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div><h2 className="font-bold text-slate-900 flex items-center gap-2"><UserCog className="w-5 h-5"/>Staff governance</h2><p className="text-xs text-slate-500 mt-1">Employment status and Principal appointment are controlled here.</p></div>
          <input value={search} onChange={(e)=>setSearch(e.target.value)} placeholder="Search staff name, email or ID" className="w-full sm:max-w-xs border rounded-lg px-3 py-2 text-sm" />
        </div>
        {loading ? <div className="p-8 text-center text-sm text-slate-500">Loading school accounts…</div> : staffList.length === 0 ? <div className="p-8 text-center text-sm text-slate-500">No staff accounts found.</div> : (
          <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-slate-50 text-slate-500"><tr><th className="text-left p-3">Staff member</th><th className="text-left p-3">Current role</th><th className="text-left p-3">Employment</th><th className="text-right p-3">Actions</th></tr></thead><tbody className="divide-y">
            {staffList.map((person)=><tr key={person.id} className="align-top"><td className="p-3"><div className="font-semibold text-slate-900">{person.full_name}</div><div className="text-xs text-slate-500">{person.email || 'No email'} {person.staff_id ? `• ${person.staff_id}` : ''}</div></td><td className="p-3 capitalize">{person.role?.replaceAll('_',' ')}</td><td className="p-3"><span className={`inline-flex px-2 py-1 rounded-full text-xs font-semibold ${person.employment_status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>{STATUS_LABELS[person.employment_status] || person.employment_status}</span>{person.employment_status_reason && <div className="text-xs text-slate-500 mt-1">{person.employment_status_reason}</div>}</td><td className="p-3"><div className="flex flex-wrap justify-end gap-2">
              {person.role !== 'principal' && person.employment_status === 'active' && <button disabled={busyId===person.id} onClick={()=>appointPrincipal(person)} className="px-2.5 py-1.5 rounded-md bg-primary text-white text-xs font-semibold disabled:opacity-50">Appoint Principal</button>}
              <select disabled={busyId===person.id} value={person.employment_status} onChange={(e)=>changeStatus(person,e.target.value)} className="border rounded-md px-2 py-1.5 text-xs bg-white disabled:opacity-50" aria-label={`Employment status for ${person.full_name}`}>
                <option value="active">Active</option><option value="suspended">Suspend</option><option value="on_leave">On leave</option><option value="terminated">Terminate</option>
              </select>
            </div></td></tr>)}
          </tbody></table></div>
        )}
      </section>

      <section className="bg-white border rounded-xl overflow-hidden">
        <div className="p-5 border-b"><h2 className="font-bold text-slate-900">Principal appointment history</h2><p className="text-xs text-slate-500 mt-1">Leadership changes are retained for accountability.</p></div>
        {appointments.length === 0 ? <p className="p-5 text-sm text-slate-500">No Principal appointment has been recorded yet. The first account owner can appoint a Principal from the staff list.</p> : <div className="divide-y">{appointments.map((item)=><div key={item.id} className="p-4 flex flex-col sm:flex-row sm:justify-between gap-1"><div><p className="font-semibold text-sm">{item.principal?.full_name || 'Staff account'}</p><p className="text-xs text-slate-500">Appointed {new Date(item.appointed_at).toLocaleString()}</p></div><span className={`text-xs font-semibold ${item.ended_at ? 'text-slate-500' : 'text-emerald-700'}`}>{item.ended_at ? `Ended ${new Date(item.ended_at).toLocaleDateString()}` : 'Current Principal'}</span></div>)}</div>}
      </section>
      <p className="text-xs text-slate-500">The Super Admin is the proprietor-level authority. Day-to-day academic and financial operations remain in the Principal and staff portals.</p>
    </div>
  );
}
