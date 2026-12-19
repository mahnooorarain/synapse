import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard, AuthenticatedRequest } from '../auth/guards/jwt-auth.guard';
import { AnalyticsService } from './analytics.service';
import { AnalyticsQueryDto } from './dto/analytics-query.dto';

@Controller('analytics')
@UseGuards(JwtAuthGuard)
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('overview')
  overview(@Req() request: AuthenticatedRequest, @Query() query: AnalyticsQueryDto) {
    return this.analyticsService.overview(request.user!.id, query);
  }

  @Get('revenue')
  revenue(@Req() request: AuthenticatedRequest, @Query() query: AnalyticsQueryDto) {
    return this.analyticsService.revenue(request.user!.id, query);
  }

  @Get('products')
  products(@Req() request: AuthenticatedRequest, @Query() query: AnalyticsQueryDto) {
    return this.analyticsService.products(request.user!.id, query);
  }

  @Get('categories')
  categories(@Req() request: AuthenticatedRequest, @Query() query: AnalyticsQueryDto) {
    return this.analyticsService.categories(request.user!.id, query);
  }

  @Get('customers')
  customers(@Req() request: AuthenticatedRequest, @Query() query: AnalyticsQueryDto) {
    return this.analyticsService.customers(request.user!.id, query);
  }

  @Get('customers/segments')
  customerSegments(@Req() request: AuthenticatedRequest, @Query() query: AnalyticsQueryDto) {
    return this.analyticsService.customerSegments(request.user!.id, query);
  }

  @Get('trends')
  trends(@Req() request: AuthenticatedRequest, @Query() query: AnalyticsQueryDto) {
    return this.analyticsService.trends(request.user!.id, query);
  }
}
