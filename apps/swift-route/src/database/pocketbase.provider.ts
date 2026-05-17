import PocketBase from 'pocketbase';

export const PB_CLIENT = 'PB_CLIENT';

export const PocketbaseProvider = {
  provide: PB_CLIENT,
  useFactory: async (): Promise<PocketBase> => {
    const url = process.env.PB_URL ?? 'http://127.0.0.1:8090';
    const email = process.env.PB_ADMIN_EMAIL ?? 'admin@swiftroute.local';
    const password = process.env.PB_ADMIN_PASSWORD ?? 'changeme123';

    const pb = new PocketBase(url);
    await pb.collection('_superusers').authWithPassword(email, password);

    pb.beforeSend = async (reqUrl, options) => {
      if (!pb.authStore.isValid) {
        await pb.collection('_superusers').authWithPassword(email, password);
      }
      return { url: reqUrl, options };
    };

    return pb;
  },
};
