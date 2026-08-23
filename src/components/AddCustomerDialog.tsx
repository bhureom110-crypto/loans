import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from './ui/dialog';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { db } from '../lib/firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { UserPlus, User, Phone, MapPin } from 'lucide-react';

export function AddCustomerDialog({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !phone) return;

    setLoading(true);
    try {
      await addDoc(collection(db, 'customers'), {
        name,
        phone,
        address,
        createdAt: serverTimestamp(),
      });
      setOpen(false);
      setName('');
      setPhone('');
      setAddress('');
    } catch (error) {
      console.error('Error adding customer:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={children} />
      <DialogContent className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[calc(100%-1.5rem)] sm:w-full sm:max-w-[460px] max-h-[92vh] flex flex-col p-0 overflow-y-auto overscroll-contain rounded-3xl sm:rounded-[2.5rem] border-none shadow-2xl bg-white z-50">
        <div className="bg-stone-900 p-6 sm:p-8 text-white shrink-0">
          <DialogHeader>
            <DialogTitle className="text-2xl sm:text-3xl font-black flex items-center gap-3">
              <UserPlus className="w-7 h-7 text-amber-400" />
              New Customer
            </DialogTitle>
          </DialogHeader>
        </div>
        <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-6 bg-white">
          <div className="space-y-3">
            <Label htmlFor="name" className="text-stone-600 font-black text-lg flex items-center gap-2">
              <User className="w-5 h-5" /> Full Name
            </Label>
            <Input 
              id="name" 
              placeholder="e.g. Om Bhure" 
              className="h-16 rounded-2xl border-stone-200 text-xl font-bold px-6 focus:ring-stone-900"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div className="space-y-3">
            <Label htmlFor="phone" className="text-stone-600 font-black text-lg flex items-center gap-2">
              <Phone className="w-5 h-5" /> Phone Number
            </Label>
            <Input 
              id="phone" 
              placeholder="e.g. 9876543210" 
              className="h-16 rounded-2xl border-stone-200 text-xl font-bold px-6 focus:ring-stone-900"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
            />
          </div>
          <div className="space-y-3">
            <Label htmlFor="address" className="text-stone-600 font-black text-lg flex items-center gap-2">
              <MapPin className="w-5 h-5" /> Address (Optional)
            </Label>
            <Input 
              id="address" 
              placeholder="e.g. 123 Street, City" 
              className="h-16 rounded-2xl border-stone-200 text-xl font-bold px-6 focus:ring-stone-900"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </div>
          <Button 
            type="submit" 
            className="w-full h-20 bg-stone-900 hover:bg-stone-800 text-white rounded-2xl font-black text-2xl mt-4 shadow-xl shadow-stone-100 transition-all active:scale-[0.98]"
            disabled={loading}
          >
            {loading ? 'Adding...' : 'Save Customer'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
