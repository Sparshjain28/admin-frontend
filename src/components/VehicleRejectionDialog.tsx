import { Ambulance, Ban, Bike, Bus, Truck, type LucideIcon } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { buttonVariants } from '@/components/ui/button';
import type { VehicleRejection, VehicleType } from '@/lib/vehicleEligibility';

const TYPE_ICONS: Partial<Record<VehicleType, LucideIcon>> = { bike: Bike, truck: Truck, bus: Bus, ambulance: Ambulance };

/** Shown on Add Lead when the RC says we cannot finance the vehicle. */
export default function VehicleRejectionDialog({ rejection, open, onClose }: {
  rejection: VehicleRejection | null;
  open: boolean;
  onClose: () => void;
}) {
  if (!rejection) return null;
  const Icon = (rejection.type && TYPE_ICONS[rejection.type]) || Ban;
  return (
    <AlertDialog open={open} onOpenChange={next => { if (!next) onClose(); }}>
      <AlertDialogContent className="w-[calc(100%-2rem)] max-w-md rounded-lg">
        <AlertDialogHeader>
          <div className="mx-auto mb-2 flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-red-600">
            <Icon size={28} />
          </div>
          <AlertDialogTitle className="text-center">Cannot Proceed With This Vehicle</AlertDialogTitle>
          <AlertDialogDescription className="text-center">{rejection.message}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="sm:justify-center">
          {/* Radix focuses the Cancel button when the popup opens, so Enter closes it. */}
          <AlertDialogCancel className={buttonVariants()}>OK</AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
