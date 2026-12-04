import { Module } from '@nestjs/common';
import { GeoModule } from '../geo/geo.module.js';
import { PlacesModule } from '../places/places.module.js';
import { CatalogService } from './catalog.service.js';

@Module({
  imports: [GeoModule, PlacesModule],
  providers: [CatalogService],
})
export class CatalogModule {}
