import React, { useState } from 'react';
import { X, ShieldCheck, Loader2, CalendarDays } from 'lucide-react';
import { Product } from '../../types';
import { formatNaira } from '../../services/store';
import { useShop } from '../../context/ShopContext';

interface BNPLModalProps {
  product: Product | null;
  onClose: () => void;
}

interface ApiResult {
  message?: string;
  applicationId?: string;
  error?: string;
}

export const BNPLModal: React.FC<BNPLModalProps> = ({ product, onClose }) => {
  const { showToast } = useShop();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('+234');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [downPayment, setDownPayment] = useState('');
  const [tenureMonths, setTenureMonths] = useState('6');
  const [paymentInterval, setPaymentInterval] = useState<'WEEKLY' | 'BIWEEKLY' | 'MONTHLY'>('MONTHLY');
  const [submitting, setSubmitting] = useState(false);
  const [submittedReference, setSubmittedReference] = useState('');

  if (!product) return null;

  const submitApplication = async (event: React.FormEvent) => {
    event.preventDefault();
    const deposit = Number(downPayment);
    if (!firstName.trim() || !lastName.trim() || !email.trim() || !phone.trim() || !dateOfBirth || !deposit || deposit <= 0) {
      showToast('Please complete all required fields with a valid deposit.', 'error');
      return;
    }
    if (deposit >= product.price) {
      showToast('Your down payment must be less than the product price.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/credably', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product: { id: product.id, name: product.name, price: product.price, category: product.category, image: product.image },
          customer: { firstName: firstName.trim(), lastName: lastName.trim(), email: email.trim(), phone: phone.trim(), dateOfBirth },
          downPayment: deposit,
          tenureMonths: Number(tenureMonths),
          paymentInterval,
        }),
      });
      const result = await response.json() as ApiResult;
      if (!response.ok) throw new Error(result.error || result.message || 'Credably could not process the application.');
      setSubmittedReference(result.applicationId || 'Application received');
      showToast('Your financing application has been submitted to Credably.', 'success');
    } catch (error: any) {
      showToast(error?.message || 'Unable to submit your application. Please try again.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs">
      <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden max-h-[94vh] flex flex-col">
        <div className="bg-[#002B7F] text-white p-4 flex items-center justify-between">
          <div>
            <h3 className="text-base font-extrabold">Buy Now Pay Later</h3>
            <p className="text-[11px] text-blue-200">Financing through Credably</p>
          </div>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-white/10" aria-label="Close"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-5 space-y-4 overflow-y-auto">
          <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 border">
            <img src={product.image} alt={product.name} className="w-14 h-14 rounded-lg object-cover" />
            <div className="min-w-0"><p className="text-xs font-semibold">{product.name}</p><p className="font-extrabold">{formatNaira(product.price)}</p></div>
          </div>
          {submittedReference ? (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-center space-y-2">
              <ShieldCheck className="w-8 h-8 text-emerald-700 mx-auto" />
              <h4 className="font-bold text-emerald-900">Application submitted</h4>
              <p className="text-xs text-emerald-800">Credably has received your financing application.</p>
              <p className="text-xs font-bold text-emerald-900 break-all">Reference: {submittedReference}</p>
              <button onClick={onClose} className="w-full py-3 bg-[#0B4FD8] text-white text-sm font-bold rounded-xl">Done</button>
            </div>
          ) : (
            <form onSubmit={submitApplication} className="space-y-3">
              <div className="flex gap-2 p-3 rounded-xl bg-blue-50 border border-blue-100 text-xs text-blue-950">
                <ShieldCheck className="w-5 h-5 shrink-0" />
                <p>Credably handles the financing assessment and approval. C-LEO Market does not approve or reject financing applications.</p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-[11px] font-semibold text-slate-700">First name *<input required value={firstName} onChange={e => setFirstName(e.target.value)} autoComplete="given-name" className="mt-1 w-full rounded-lg border p-2 text-xs" /></label>
                <label className="text-[11px] font-semibold text-slate-700">Last name *<input required value={lastName} onChange={e => setLastName(e.target.value)} autoComplete="family-name" className="mt-1 w-full rounded-lg border p-2 text-xs" /></label>
              </div>
              <label className="block text-[11px] font-semibold text-slate-700">Email address *<input required type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" className="mt-1 w-full rounded-lg border p-2 text-xs" /></label>
              <label className="block text-[11px] font-semibold text-slate-700">Phone number (include +234) *<input required type="tel" value={phone} onChange={e => setPhone(e.target.value)} autoComplete="tel" placeholder="+2348012345678" className="mt-1 w-full rounded-lg border p-2 text-xs" /></label>
              <label className="block text-[11px] font-semibold text-slate-700">Date of birth *<span className="relative block"><CalendarDays className="absolute left-2 top-2.5 w-4 h-4 text-slate-400 pointer-events-none" /><input required type="date" value={dateOfBirth} onChange={e => setDateOfBirth(e.target.value)} className="mt-1 w-full rounded-lg border p-2 pl-8 text-xs" /></span></label>
              <label className="block text-[11px] font-semibold text-slate-700">Down payment (₦) *<input required type="number" min="1" max={Math.max(1, product.price - 1)} value={downPayment} onChange={e => setDownPayment(e.target.value)} placeholder="Enter amount you can pay now" className="mt-1 w-full rounded-lg border p-2 text-xs" /></label>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-[11px] font-semibold text-slate-700">Repayment term<select value={tenureMonths} onChange={e => setTenureMonths(e.target.value)} className="mt-1 w-full rounded-lg border p-2 text-xs">{Array.from({length:24},(_,i)=>i+1).map(n=><option key={n} value={n}>{n} {n===1?'month':'months'}</option>)}</select></label>
                <label className="text-[11px] font-semibold text-slate-700">Payment interval<select value={paymentInterval} onChange={e => setPaymentInterval(e.target.value as any)} className="mt-1 w-full rounded-lg border p-2 text-xs"><option value="WEEKLY">Weekly</option><option value="BIWEEKLY">Every 2 weeks</option><option value="MONTHLY">Monthly</option></select></label>
              </div>
              <p className="text-[10px] text-slate-500">By continuing, you agree that these details may be sent securely to Credably to assess your application. Approval is subject to Credably's assessment.</p>
              <button type="submit" disabled={submitting} className="w-full py-3 bg-[#0B4FD8] disabled:opacity-60 text-white text-sm font-bold rounded-xl flex items-center justify-center gap-2">
                {submitting ? <><Loader2 className="w-4 h-4 animate-spin" />Submitting…</> : 'Submit application to Credably'}
              </button>
            </form>
          )}
          {!submittedReference && <button onClick={onClose} className="w-full py-2 text-slate-600 text-sm font-semibold">Cancel</button>}
        </div>
      </div>
    </div>
  );
};
