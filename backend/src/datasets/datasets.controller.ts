import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard, AuthenticatedRequest } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { UserRole } from '../users/user.entity';
import { DatasetsService, MAX_UPLOAD_BYTES } from './datasets.service';
import {
  AppendManualRowsDto,
  GoogleSheetsDatasetDto,
  ManualDatasetDto,
  PasteDatasetDto,
  SampleDatasetDto,
} from './dto/dataset-sources.dto';
import { UploadDatasetDto } from './dto/upload-dataset.dto';

/**
 * Mutations (create/import/manual/delete) require admin or analyst;
 * GET list/detail/preview stay open to viewers. Ownership checks in the
 * service still apply to every role.
 */
@Controller('datasets')
@UseGuards(JwtAuthGuard, RolesGuard)
export class DatasetsController {
  constructor(private readonly datasetsService: DatasetsService) {}

  @Post('upload')
  @Roles(UserRole.ADMIN, UserRole.ANALYST)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_UPLOAD_BYTES },
    }),
  )
  upload(
    @Req() request: AuthenticatedRequest,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() dto: UploadDatasetDto,
  ) {
    return this.datasetsService.upload(request.user!.id, file, dto.workspaceId, dto.mapping, request.user!.email);
  }

  @Post('paste')
  @Roles(UserRole.ADMIN, UserRole.ANALYST)
  paste(@Req() request: AuthenticatedRequest, @Body() dto: PasteDatasetDto) {
    return this.datasetsService.createFromPaste(
      request.user!.id,
      dto.content,
      dto.name,
      dto.workspaceId,
      dto.mapping,
      request.user!.email,
    );
  }

  @Post('google-sheets')
  @Roles(UserRole.ADMIN, UserRole.ANALYST)
  googleSheets(@Req() request: AuthenticatedRequest, @Body() dto: GoogleSheetsDatasetDto) {
    return this.datasetsService.createFromGoogleSheets(
      request.user!.id,
      dto.url,
      dto.name,
      dto.workspaceId,
      request.user!.email,
    );
  }

  @Post('sample')
  @Roles(UserRole.ADMIN, UserRole.ANALYST)
  sample(@Req() request: AuthenticatedRequest, @Body() dto: SampleDatasetDto) {
    return this.datasetsService.createFromSample(request.user!.id, dto?.workspaceId, request.user!.email);
  }

  @Post('manual')
  @Roles(UserRole.ADMIN, UserRole.ANALYST)
  manual(@Req() request: AuthenticatedRequest, @Body() dto: ManualDatasetDto) {
    return this.datasetsService.createFromManual(
      request.user!.id,
      dto.rows,
      dto.name,
      dto.workspaceId,
      request.user!.email,
    );
  }

  @Post(':id/manual-rows')
  @Roles(UserRole.ADMIN, UserRole.ANALYST)
  appendManualRows(
    @Req() request: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AppendManualRowsDto,
  ) {
    return this.datasetsService.appendManualRows(request.user!.id, id, dto.rows, request.user!.email);
  }

  @Get()
  listMine(@Req() request: AuthenticatedRequest) {
    return this.datasetsService.listMine(request.user!.id, request.user!.role);
  }

  @Get(':id')
  getOne(
    @Req() request: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.datasetsService.getWithDateRange(request.user!.id, id);
  }

  @Get(':id/preview')
  preview(
    @Req() request: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('limit') limit?: string,
  ) {
    return this.datasetsService.preview(
      request.user!.id,
      id,
      limit ? Number(limit) || 20 : 20,
    );
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN, UserRole.ANALYST)
  remove(
    @Req() request: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.datasetsService.remove(request.user!.id, id, request.user!.email);
  }
}
