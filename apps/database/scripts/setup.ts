import PocketBase from "pocketbase";

const PB_URL = process.env.PB_URL ?? "http://127.0.0.1:8090";
const PB_ADMIN_EMAIL = process.env.PB_ADMIN_EMAIL ?? "admin@swiftroute.local";
const PB_ADMIN_PASSWORD = process.env.PB_ADMIN_PASSWORD ?? "changeme123";

async function setup(): Promise<void> {
  const pb = new PocketBase(PB_URL);

  console.log(`Connecting to PocketBase at ${PB_URL}...`);
  await pb.collection('_superusers').authWithPassword(PB_ADMIN_EMAIL, PB_ADMIN_PASSWORD);
  console.log("Authenticated as admin.");

  const existing = await pb.collections.getFullList();
  const existingNames = new Set(existing.map((c) => c.name));

  // --- couriers ---
  if (existingNames.has("couriers")) {
    console.log("Collection 'couriers' already exists — skipping.");
  } else {
    await pb.collections.create({
      name: "couriers",
      type: "base",
      fields: [
        { name: "name", type: "text", required: true },
      ],
    });
    console.log("Created collection: couriers");
  }

  const couriersCollection = await pb.collections.getOne("couriers");

  // --- delivery_jobs ---
  if (existingNames.has("delivery_jobs")) {
    console.log("Collection 'delivery_jobs' already exists — skipping.");
  } else {
    await pb.collections.create({
      name: "delivery_jobs",
      type: "base",
      fields: [
        { name: "pickup_address", type: "text", required: true },
        { name: "dropoff_address", type: "text", required: true },
        {
          name: "package_type",
          type: "select",
          required: true,
          maxSelect: 1,
          values: ["document", "perishable", "fragile", "appliance", "furniture"],
        },
        {
          name: "status",
          type: "select",
          required: true,
          maxSelect: 1,
          values: ["assigned", "in-transit", "delivered"],
        },
        {
          name: "courier",
          type: "relation",
          required: true,
          collectionId: couriersCollection.id,
          maxSelect: 1,
          cascadeDelete: false,
        },
      ],
    });
    console.log("Created collection: delivery_jobs");
  }

  const deliveryJobsCollection = await pb.collections.getOne("delivery_jobs");

  // --- delivery_notes ---
  if (existingNames.has("delivery_notes")) {
    console.log("Collection 'delivery_notes' already exists — skipping.");
  } else {
    await pb.collections.create({
      name: "delivery_notes",
      type: "base",
      fields: [
        { name: "note", type: "text", required: true },
        {
          name: "delivery_job",
          type: "relation",
          required: true,
          collectionId: deliveryJobsCollection.id,
          maxSelect: 1,
          cascadeDelete: true,
        },
      ],
    });
    console.log("Created collection: delivery_notes");
  }

  console.log("\nSetup complete.");
}

setup().catch((err) => {
  console.error("Setup failed:", err.message ?? err);
  process.exit(1);
});

export { setup };
