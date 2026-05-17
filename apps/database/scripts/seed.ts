import PocketBase from "pocketbase";
import {
  courierStore,
  deliveryJobsStore,
  deliveryNotesStore,
} from "@swift-route/seed-data";

const PB_URL = process.env.PB_URL ?? "http://127.0.0.1:8090";
const PB_ADMIN_EMAIL = process.env.PB_ADMIN_EMAIL ?? "admin@swiftroute.local";
const PB_ADMIN_PASSWORD = process.env.PB_ADMIN_PASSWORD ?? "changeme123";

async function seed(): Promise<void> {
  const pb = new PocketBase(PB_URL);

  console.log(`Connecting to PocketBase at ${PB_URL}...`);
  await pb.admins.authWithPassword(PB_ADMIN_EMAIL, PB_ADMIN_PASSWORD);
  console.log("Authenticated as admin.");

  // Idempotency check: skip if data already seeded
  const existingCouriers = await pb
    .collection("couriers")
    .getList(1, 1)
    .catch(() => ({ totalItems: 0 }));

  if (existingCouriers.totalItems > 0) {
    console.log("Seed data already present — skipping.");
    return;
  }

  // Map legacy UUID → PocketBase record ID
  const courierIdMap = new Map<string, string>();
  const jobIdMap = new Map<string, string>();

  // --- seed couriers ---
  console.log("Seeding couriers...");
  for (const courier of courierStore) {
    const record = await pb.collection("couriers").create({
      name: courier.name,
    });
    courierIdMap.set(courier.id, record.id);
    console.log(`  Created courier: ${courier.name} (${record.id})`);
  }

  // --- seed delivery_jobs ---
  console.log("Seeding delivery jobs...");
  for (const job of deliveryJobsStore) {
    const courierId = courierIdMap.get(job.courier.id);
    if (!courierId) {
      throw new Error(`No PocketBase ID found for courier legacy ID: ${job.courier.id}`);
    }

    const record = await pb.collection("delivery_jobs").create({
      pickup_address: job.pickupAddress,
      dropoff_address: job.dropoffAddress,
      package_type: job.packageType,
      status: job.status,
      courier: courierId,
      created: job.createdAt.toISOString(),
      updated: job.updatedAt.toISOString(),
    });
    jobIdMap.set(job.id, record.id);
    console.log(`  Created job: ${job.pickupAddress} → ${job.dropoffAddress} (${record.id})`);
  }

  // --- seed delivery_notes ---
  console.log("Seeding delivery notes...");
  for (const note of deliveryNotesStore) {
    const jobId = jobIdMap.get(note.deliveryId);
    if (!jobId) {
      throw new Error(`No PocketBase ID found for job legacy ID: ${note.deliveryId}`);
    }

    await pb.collection("delivery_notes").create({
      note: note.note,
      delivery_job: jobId,
      created: note.createdAt.toISOString(),
    });
    console.log(`  Created note for job ${jobId}: "${note.note.slice(0, 40)}..."`);
  }

  console.log("\nSeed complete.");
  console.log(`  Couriers:       ${courierStore.length}`);
  console.log(`  Delivery jobs:  ${deliveryJobsStore.length}`);
  console.log(`  Delivery notes: ${deliveryNotesStore.length}`);
}

seed().catch((err) => {
  console.error("Seed failed:", err.message ?? err);
  process.exit(1);
});
