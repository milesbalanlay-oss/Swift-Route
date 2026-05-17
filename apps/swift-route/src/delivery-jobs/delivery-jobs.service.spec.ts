import { Test, TestingModule } from '@nestjs/testing';
import { DeliveryJobsService } from './delivery-jobs.service';
import { PB_CLIENT } from '../database/pocketbase.provider';
import { DeliveryStatus, PackageType } from '@swift-route/types';

const MOCK_COURIER_ID = 'courier0000000001';
const MOCK_JOB_ASSIGNED_ID = 'job000000000001';
const MOCK_JOB_IN_TRANSIT_ID = 'job000000000002';
const MOCK_JOB_DELIVERED_ID = 'job000000000003';

function buildMockRecord(overrides: Record<string, unknown>) {
  return {
    created: new Date('2026-04-25T08:00:00Z').toISOString(),
    updated: new Date('2026-04-25T08:00:00Z').toISOString(),
    ...overrides,
  };
}

function makeMockStore() {
  const couriers = [
    buildMockRecord({ id: MOCK_COURIER_ID, name: 'Test Courier' }),
  ];

  const delivery_jobs = [
    buildMockRecord({
      id: MOCK_JOB_ASSIGNED_ID,
      pickup_address: '1 Test St',
      dropoff_address: '2 Test St',
      package_type: PackageType.DOCUMENT,
      status: DeliveryStatus.ASSIGNED,
      courier: MOCK_COURIER_ID,
    }),
    buildMockRecord({
      id: MOCK_JOB_IN_TRANSIT_ID,
      pickup_address: '3 Test St',
      dropoff_address: '4 Test St',
      package_type: PackageType.FRAGILE,
      status: DeliveryStatus.IN_TRANSIT,
      courier: MOCK_COURIER_ID,
    }),
    buildMockRecord({
      id: MOCK_JOB_DELIVERED_ID,
      pickup_address: '5 Test St',
      dropoff_address: '6 Test St',
      package_type: PackageType.PERISHABLE,
      status: DeliveryStatus.DELIVERED,
      courier: MOCK_COURIER_ID,
    }),
  ];

  const delivery_notes: ReturnType<typeof buildMockRecord>[] = [];

  return { couriers, delivery_jobs, delivery_notes };
}

function not404() {
  const err: any = new Error('Not found');
  err.status = 404;
  return err;
}

function makeExpandedRecord(
  job: Record<string, unknown>,
  store: ReturnType<typeof makeMockStore>,
) {
  const courier = store.couriers.find((c) => c.id === job['courier']);
  const jobNotes = store.delivery_notes.filter((n) => n['delivery_job'] === job['id']);
  return { ...job, expand: { courier, delivery_notes_via_delivery_job: jobNotes } };
}

function createMockPb(store: ReturnType<typeof makeMockStore>) {
  const collection = (name: 'couriers' | 'delivery_jobs' | 'delivery_notes') => {
    const col = store[name] as Record<string, unknown>[];
    return {
      async getFullList({ filter = '' } = {}) {
        const records = col.filter((r) => {
          if (!filter) return true;
          const courierMatch = filter.match(/courier = "([^"]+)"/);
          const statusMatch = filter.match(/status = "([^"]+)"/);
          if (courierMatch && r['courier'] !== courierMatch[1]) return false;
          if (statusMatch && r['status'] !== statusMatch[1]) return false;
          return true;
        });
        return records.map((r) =>
          name === 'delivery_jobs' ? makeExpandedRecord(r, store) : r,
        );
      },
      async getOne(id: string) {
        const r = col.find((r) => r['id'] === id);
        if (!r) throw not404();
        return name === 'delivery_jobs' ? makeExpandedRecord(r, store) : r;
      },
      async getFirstListItem(filter: string) {
        const nameMatch = filter.match(/name = "([^"]+)"/);
        const r = nameMatch
          ? col.find((r) => r['name'] === nameMatch[1])
          : undefined;
        if (!r) throw not404();
        return r;
      },
      async getList(page: number, perPage: number) {
        return { totalItems: col.length, items: col.slice(0, perPage) };
      },
      async create(data: Record<string, unknown>) {
        const r = {
          id: `generated-${Date.now()}`,
          created: new Date().toISOString(),
          updated: new Date().toISOString(),
          ...data,
        };
        col.push(r);
        return r;
      },
      async update(id: string, data: Record<string, unknown>) {
        const idx = col.findIndex((r) => r['id'] === id);
        if (idx === -1) throw not404();
        col[idx] = { ...col[idx], ...data, updated: new Date().toISOString() };
        return col[idx];
      },
      async delete(id: string) {
        const idx = col.findIndex((r) => r['id'] === id);
        if (idx !== -1) col.splice(idx, 1);
      },
    };
  };

  return { collection };
}

describe('DeliveryJobsService', () => {
  let service: DeliveryJobsService;
  let store: ReturnType<typeof makeMockStore>;

  beforeEach(async () => {
    store = makeMockStore();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DeliveryJobsService,
        { provide: PB_CLIENT, useValue: createMockPb(store) },
      ],
    }).compile();

    service = module.get<DeliveryJobsService>(DeliveryJobsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
