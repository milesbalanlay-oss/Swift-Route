import type { RecordModel } from 'pocketbase';
import type { Courier, DeliveryJob, DeliveryNote } from '@swift-route/types';

export function mapRecord(record: RecordModel): DeliveryJob {
  const expandedCourier = record.expand?.courier as RecordModel | undefined;
  const expandedNotes = (record.expand?.['delivery_notes_via_delivery_job'] ??
    []) as RecordModel[];

  const courier: Courier = expandedCourier
    ? { id: expandedCourier.id, name: expandedCourier['name'] }
    : { id: record['courier'], name: '' };

  const notes: DeliveryNote[] = expandedNotes.map((n) => ({
    id: n.id,
    deliveryId: n['delivery_job'],
    note: n['note'],
    createdAt: new Date(n.created),
  }));

  return {
    id: record.id,
    createdAt: new Date(record.created),
    updatedAt: new Date(record.updated),
    pickupAddress: record['pickup_address'],
    dropoffAddress: record['dropoff_address'],
    packageType: record['package_type'],
    status: record['status'],
    courier,
    notes,
  };
}
