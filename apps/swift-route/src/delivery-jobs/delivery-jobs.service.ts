import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import PocketBase, { ClientResponseError } from 'pocketbase';
import { DeliveryStatus } from '@swift-route/types';
import type { UUID } from 'crypto';
import { PB_CLIENT } from '../database/pocketbase.provider';
import { mapRecord } from './mappers/record.mapper';
import type { CreateDeliveryJobInput } from './dto/create-delivery-job.dto';
import type { UpdateDeliveryJobInput } from './dto/put-delivery-job.dto';
import type { PatchDeliveryJobInput } from './dto/patch-delivery-job.dto';
import type { PatchStatusInput } from './dto/patch-status.dto';

const EXPAND = 'courier,delivery_notes_via_delivery_job';

const deliveryJobNotFoundException = (id: string) =>
  new NotFoundException(`Delivery Job with ID: ${id} not found`);

@Injectable()
export class DeliveryJobsService {
  constructor(@Inject(PB_CLIENT) private readonly pb: PocketBase) {}

  async findAll(courierId?: UUID, status?: DeliveryStatus) {
    const filters: string[] = [];
    if (courierId) filters.push(`courier = "${courierId}"`);
    if (status) filters.push(`status = "${status}"`);

    return (
      await this.pb.collection('delivery_jobs').getFullList({
        filter: filters.join(' && '),
        expand: EXPAND,
        sort: '-created',
      })
    ).map(mapRecord);
  }

  async findCourierJobs(courierId?: string, status?: DeliveryStatus) {
    if (!courierId) throw new BadRequestException('courierId is required');

    const filters = [`courier = "${courierId}"`];
    if (status) filters.push(`status = "${status}"`);

    return (
      await this.pb.collection('delivery_jobs').getFullList({
        filter: filters.join(' && '),
        expand: EXPAND,
        sort: '-created',
      })
    ).map(mapRecord);
  }

  async findOne(id: string) {
    try {
      const record = await this.pb
        .collection('delivery_jobs')
        .getOne(id, { expand: EXPAND });
      return mapRecord(record);
    } catch (err) {
      if (err instanceof ClientResponseError && err.status === 404) {
        throw deliveryJobNotFoundException(id);
      }
      throw err;
    }
  }

  async createOne(body: CreateDeliveryJobInput) {
    const courierId = await this.upsertCourier(body.courier);

    const jobRecord = await this.pb.collection('delivery_jobs').create({
      pickup_address: body.pickup_address,
      dropoff_address: body.dropoff_address,
      package_type: body.package_type,
      status: DeliveryStatus.ASSIGNED,
      courier: courierId,
    });

    for (const note of body.notes ?? []) {
      await this.pb.collection('delivery_notes').create({
        note,
        delivery_job: jobRecord.id,
      });
    }
  }

  async putOne(id: string, body: UpdateDeliveryJobInput) {
    const existing = await this.findOne(id);

    const courierId = await this.upsertCourier(body.courier);

    await this.pb.collection('delivery_jobs').update(id, {
      pickup_address: body.pickup_address,
      dropoff_address: body.dropoff_address,
      package_type: body.package_type,
      status: body.status,
      courier: courierId,
    });

    // Replace notes: delete existing, create new
    const existingNotes = existing.notes;
    for (const note of existingNotes) {
      await this.pb.collection('delivery_notes').delete(note.id);
    }
    for (const note of body.notes ?? []) {
      await this.pb.collection('delivery_notes').create({
        note,
        delivery_job: id,
      });
    }

    return this.findOne(id);
  }

  async patchOne(id: string, body: PatchDeliveryJobInput) {
    const existing = await this.findOne(id);

    const payload: Record<string, unknown> = {};
    if (body.pickup_address !== undefined)
      payload['pickup_address'] = body.pickup_address;
    if (body.dropoff_address !== undefined)
      payload['dropoff_address'] = body.dropoff_address;
    if (body.package_type !== undefined)
      payload['package_type'] = body.package_type;
    if (body.status !== undefined) payload['status'] = body.status;
    if (body.courier !== undefined)
      payload['courier'] = await this.upsertCourier(body.courier);

    if (Object.keys(payload).length > 0) {
      await this.pb.collection('delivery_jobs').update(id, payload);
    }

    if (body.notes !== undefined) {
      for (const note of existing.notes) {
        await this.pb.collection('delivery_notes').delete(note.id);
      }
      for (const note of body.notes) {
        await this.pb.collection('delivery_notes').create({
          note,
          delivery_job: id,
        });
      }
    }

    return this.findOne(id);
  }

  async patchStatus(id: string, body: PatchStatusInput) {
    const job = await this.findOne(id);

    const oldStatus = job.status;
    const newStatus = body.status;
    const invalidStatusException = new UnprocessableEntityException(
      `New delivery status for ID: ${id} not valid. Old: ${oldStatus}, New: ${newStatus}`,
    );

    switch (oldStatus) {
      case DeliveryStatus.ASSIGNED:
        if (newStatus !== DeliveryStatus.IN_TRANSIT) throw invalidStatusException;
        break;
      case DeliveryStatus.IN_TRANSIT:
        if (newStatus !== DeliveryStatus.DELIVERED) throw invalidStatusException;
        break;
      case DeliveryStatus.DELIVERED:
        throw invalidStatusException;
    }

    await this.pb.collection('delivery_jobs').update(id, { status: newStatus });
    return this.findOne(id);
  }

  async deleteOne(id: string) {
    await this.findOne(id);
    // delivery_notes cascade-delete via PocketBase relation (cascadeDelete: true)
    await this.pb.collection('delivery_jobs').delete(id);
  }

  private async upsertCourier(name: string): Promise<string> {
    const existing = await this.pb
      .collection('couriers')
      .getFirstListItem(`name = "${name}"`)
      .catch(() => null);

    if (existing) return existing.id;

    const created = await this.pb
      .collection('couriers')
      .create({ name });
    return created.id;
  }
}
