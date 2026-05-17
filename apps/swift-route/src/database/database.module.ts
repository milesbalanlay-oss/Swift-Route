import { Global, Module } from '@nestjs/common';
import { PocketbaseProvider } from './pocketbase.provider';

@Global()
@Module({
  providers: [PocketbaseProvider],
  exports: [PocketbaseProvider],
})
export class DatabaseModule {}
