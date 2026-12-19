import { useMemo, useState } from 'react';
import { Plus, X, Loader2 } from 'lucide-react';
import {
  AddressRecord,
  EmployeeRecord,
  ProjectRecord,
  SchemeRecord,
  UserProfile,
} from '../lib/types';

export function GPAllotmentView({
  user,
  addresses,
  employees,
  projects,
  onAllot,
  onAddGP,
}: {
  user: UserProfile;
  addresses: AddressRecord[];
  employees: EmployeeRecord[];
  projects: ProjectRecord[];
  onAllot: (gp: string, emp: EmployeeRecord, cascade: boolean) => Promise<void>;
  onAddGP: (district: string, block: string, gp: string, village: string) => Promise<void>;
}) {
  const gps = useMemo(
    () =>
      Array.from(
        new Set(
          addresses
            .map((a) => a.gp)
            .concat(projects.map((p) => p.gp))
            .filter(Boolean)
        )
      ).sort(),
    [addresses, projects]
  );

  const [selectedEmp, setSelectedEmp] = useState<Record<string, string>>({});
  const [cascadeMap, setCascadeMap] = useState<Record<string, boolean>>({});
  const [busyGP, setBusyGP] = useState<string | null>(null);
  const [newGP, setNewGP] = useState('');
  const [newVillage, setNewVillage] = useState('');

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Gram Panchayat Allotment Manager</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Jurisdiction: {user.district || 'All Districts'} · {user.block ? `${user.block} Block` : 'All Blocks'}
          </p>
        </div>
      </div>

      {/* Add GP quick row */}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!newGP.trim()) return;
          await onAddGP(user.district || 'Gajapati', user.block || 'Mohana', newGP.trim(), newVillage.trim());
          setNewGP('');
          setNewVillage('');
        }}
        className="flex flex-wrap gap-2 items-center bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs"
      >
        <input
          value={newGP}
          onChange={(e) => setNewGP(e.target.value)}
          placeholder="Add Gram Panchayat name..."
          className="flex-1 min-w-[180px] border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
        />
        <input
          value={newVillage}
          onChange={(e) => setNewVillage(e.target.value)}
          placeholder="Village (optional)"
          className="w-48 border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
        />
        <button type="submit" className="inline-flex items-center gap-1 px-3 py-1.5 font-semibold text-white bg-navy-900 rounded-lg hover:bg-navy-800">
          <Plus className="w-3.5 h-3.5" /> Add GP
        </button>
      </form>

      <div className="overflow-x-auto border border-slate-200 rounded-lg">
        <table className="w-full text-xs border-collapse min-w-[680px]">
          <thead>
            <tr className="bg-navy-900 text-white text-left">
              <th className="py-2.5 px-3 font-semibold">Gram Panchayat</th>
              <th className="py-2.5 px-3 font-semibold">Currently Assigned AE / JE</th>
              <th className="py-2.5 px-3 font-semibold">Reassign To</th>
              <th className="py-2.5 px-3 font-semibold text-center">Cascade Active Projects</th>
              <th className="py-2.5 px-3 font-semibold text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {gps.map((gp) => {
              const owner = employees.find((e) =>
                e.allottedGPs.toLowerCase().includes(gp.toLowerCase())
              );
              const pickId = selectedEmp[gp] || owner?.id || employees[0]?.id || '';
              const cascade = cascadeMap[gp] ?? true;
              return (
                <tr key={gp} className="hover:bg-slate-50">
                  <td className="py-2.5 px-3 font-semibold text-slate-900">{gp}</td>
                  <td className="py-2.5 px-3 text-slate-700">
                    {owner ? `${owner.name} (${owner.designation})` : <span className="text-red-600">Unassigned</span>}
                  </td>
                  <td className="py-2.5 px-3">
                    <select
                      value={pickId}
                      onChange={(e) => setSelectedEmp({ ...selectedEmp, [gp]: e.target.value })}
                      className="border border-slate-300 rounded-lg px-2 py-1 bg-white w-full max-w-[240px]"
                    >
                      {employees.map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.name} ({e.designation})
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    <input
                      type="checkbox"
                      checked={cascade}
                      onChange={(e) => setCascadeMap({ ...cascadeMap, [gp]: e.target.checked })}
                    />
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <button
                      disabled={!pickId || busyGP === gp || employees.length === 0}
                      onClick={async () => {
                        const emp = employees.find((x) => x.id === pickId);
                        if (!emp) return;
                        setBusyGP(gp);
                        try {
                          await onAllot(gp, emp, cascade);
                        } finally {
                          setBusyGP(null);
                        }
                      }}
                      className="px-3 py-1 font-semibold text-white bg-navy-900 rounded hover:bg-navy-800 disabled:opacity-40"
                    >
                      {busyGP === gp ? 'Saving...' : 'Allot'}
                    </button>
                  </td>
                </tr>
              );
            })}
            {gps.length === 0 && (
              <tr><td colSpan={5} className="py-8 text-center text-slate-500">No Gram Panchayats found yet. Add one above.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function EmployeesManagerView({
  user,
  employees,
  schemes,
  onSaveEmployee,
  onAddScheme,
}: {
  user: UserProfile;
  employees: EmployeeRecord[];
  schemes: SchemeRecord[];
  onSaveEmployee: (emp: Omit<EmployeeRecord, 'id' | 'createdBy'> & { id?: string }) => Promise<void>;
  onAddScheme: (slNo: string, name: string, accountNo: string, bank: string, ifsc: string) => Promise<void>;
}) {
  const [modalEmp, setModalEmp] = useState<Partial<EmployeeRecord> | null>(null);
  const [saving, setSaving] = useState(false);
  const [schForm, setSchForm] = useState({ name: '', accountNo: '', bank: '', ifsc: '' });

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">AE / JE Profile Manager</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Map each engineer&apos;s Google email address to automatically scope their assigned projects and photo uploads.
            </p>
          </div>
          <button
            onClick={() =>
              setModalEmp({
                slNo: employees.length + 1,
                district: user.district || 'Gajapati',
                block: user.block || 'Mohana',
                title: 'Sri',
                name: '',
                designation: 'Junior Engineer',
                allottedGPs: '',
                gender: 'Male',
                email: '',
                mobile: '',
                userId: '',
              })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
          >
            <Plus className="w-4 h-4" /> Add Engineer
          </button>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-xs border-collapse min-w-[760px]">
            <thead>
              <tr className="bg-navy-900 text-white text-left">
                <th className="py-2.5 px-3 font-semibold">Sl</th>
                <th className="py-2.5 px-3 font-semibold">Name</th>
                <th className="py-2.5 px-3 font-semibold">Designation</th>
                <th className="py-2.5 px-3 font-semibold">Allotted GPs</th>
                <th className="py-2.5 px-3 font-semibold">Google Email / Mobile</th>
                <th className="py-2.5 px-3 font-semibold">User ID</th>
                <th className="py-2.5 px-3 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {employees.map((e) => (
                <tr key={e.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-3 font-mono tabular-nums">{e.slNo}</td>
                  <td className="py-2.5 px-3 font-semibold text-slate-900">{e.title} {e.name}</td>
                  <td className="py-2.5 px-3 text-slate-700">{e.designation}</td>
                  <td className="py-2.5 px-3 text-slate-700">{e.allottedGPs || '-'}</td>
                  <td className="py-2.5 px-3">
                    <div className="font-mono text-slate-800">{e.email || '-'}</div>
                    <div className="font-mono text-slate-500">{e.mobile || ''}</div>
                  </td>
                  <td className="py-2.5 px-3 font-mono text-slate-600">{e.userId}</td>
                  <td className="py-2.5 px-3 text-right">
                    <button
                      onClick={() => setModalEmp(e)}
                      className="px-2.5 py-1 text-navy-900 border border-slate-300 rounded hover:bg-slate-100 font-medium"
                    >
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
              {employees.length === 0 && (
                <tr><td colSpan={7} className="py-8 text-center text-slate-500">No engineers added yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Schemes Reference Manager */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">Schemes &amp; Head of Accounts</h3>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!schForm.name.trim()) return;
            await onAddScheme(String(schemes.length + 1), schForm.name, schForm.accountNo, schForm.bank, schForm.ifsc);
            setSchForm({ name: '', accountNo: '', bank: '', ifsc: '' });
          }}
          className="grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs"
        >
          <input value={schForm.name} onChange={(e) => setSchForm({ ...schForm, name: e.target.value })} placeholder="Scheme name *" className="border border-slate-300 rounded-lg px-2.5 py-1.5" />
          <input value={schForm.bank} onChange={(e) => setSchForm({ ...schForm, bank: e.target.value })} placeholder="Bank name" className="border border-slate-300 rounded-lg px-2.5 py-1.5" />
          <input value={schForm.accountNo} onChange={(e) => setSchForm({ ...schForm, accountNo: e.target.value })} placeholder="Account No" className="border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono" />
          <input value={schForm.ifsc} onChange={(e) => setSchForm({ ...schForm, ifsc: e.target.value })} placeholder="IFSC" className="border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono" />
          <button type="submit" className="px-3 py-1.5 font-semibold text-white bg-navy-900 rounded-lg hover:bg-navy-800">Add Scheme</button>
        </form>
        <div className="divide-y divide-slate-100 text-xs">
          {schemes.map((s) => (
            <div key={s.id} className="py-2 flex flex-wrap justify-between gap-2">
              <span className="font-medium text-slate-900">{s.name}</span>
              <span className="font-mono text-slate-600">{s.bank} · {s.accountNo} · {s.ifsc}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Employee Edit Modal */}
      {modalEmp && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white max-w-lg w-full rounded-xl border border-slate-200 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 bg-navy-900 text-white">
              <h3 className="text-sm font-semibold">{modalEmp.id ? 'Edit Engineer Profile' : 'Add Engineer Profile'}</h3>
              <button onClick={() => setModalEmp(null)} className="text-slate-300 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setSaving(true);
                try {
                  await onSaveEmployee({
                    id: modalEmp.id,
                    slNo: Number(modalEmp.slNo || 1),
                    district: modalEmp.district || '',
                    block: modalEmp.block || '',
                    title: modalEmp.title || 'Sri',
                    name: modalEmp.name || '',
                    designation: modalEmp.designation || 'Junior Engineer',
                    allottedGPs: modalEmp.allottedGPs || '',
                    gender: (modalEmp.gender as EmployeeRecord['gender']) || 'Male',
                    email: modalEmp.email || '',
                    mobile: modalEmp.mobile || '',
                    userId: modalEmp.userId || '',
                  });
                  setModalEmp(null);
                } finally {
                  setSaving(false);
                }
              }}
              className="p-5 space-y-3 text-xs"
            >
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Title</label>
                  <input value={modalEmp.title || ''} onChange={(e) => setModalEmp({ ...modalEmp, title: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5" />
                </div>
                <div className="col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">Full Name *</label>
                  <input required value={modalEmp.name || ''} onChange={(e) => setModalEmp({ ...modalEmp, name: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Designation</label>
                  <input value={modalEmp.designation || ''} onChange={(e) => setModalEmp({ ...modalEmp, designation: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Gender</label>
                  <select value={modalEmp.gender || 'Male'} onChange={(e) => setModalEmp({ ...modalEmp, gender: e.target.value as EmployeeRecord['gender'] })} className="w-full border border-slate-300 rounded-lg px-2 py-1.5 bg-white">
                    <option>Male</option><option>Female</option><option>Other</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">District</label>
                  <input value={modalEmp.district || ''} onChange={(e) => setModalEmp({ ...modalEmp, district: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Block</label>
                  <input value={modalEmp.block || ''} onChange={(e) => setModalEmp({ ...modalEmp, block: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5" />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Allotted GPs (comma separated)</label>
                <input value={modalEmp.allottedGPs || ''} onChange={(e) => setModalEmp({ ...modalEmp, allottedGPs: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Google Email *</label>
                  <input type="email" required value={modalEmp.email || ''} onChange={(e) => setModalEmp({ ...modalEmp, email: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Mobile</label>
                  <input value={modalEmp.mobile || ''} onChange={(e) => setModalEmp({ ...modalEmp, mobile: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono" />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">User ID</label>
                <input value={modalEmp.userId || ''} onChange={(e) => setModalEmp({ ...modalEmp, userId: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalEmp(null)} className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg">Cancel</button>
                <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold text-white bg-navy-900 rounded-lg hover:bg-navy-800 disabled:opacity-50">
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Save Profile
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
