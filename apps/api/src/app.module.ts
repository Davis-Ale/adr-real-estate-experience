import { Module } from '@nestjs/common';
import { AnalyticsModule } from './analytics/analytics.module.js';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { CatalogModule } from './catalog/catalog.module.js';
import { DatabaseModule } from './database/database.module.js';
import { ExperiencesModule } from './experiences/experiences.module.js';
import { GeoModule } from './geo/geo.module.js';
import { IntelligenceModule } from './intelligence/intelligence.module.js';
import { OrganizationsModule } from './organizations/organizations.module.js';
import { PlacesModule } from './places/places.module.js';
import { PropertiesModule } from './properties/properties.module.js';

@Module({
  imports: [
    DatabaseModule,
    OrganizationsModule,
    PropertiesModule,
    ExperiencesModule,
    GeoModule,
    PlacesModule,
    AnalyticsModule,
    IntelligenceModule,
    CatalogModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
