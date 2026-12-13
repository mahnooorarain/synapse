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
import { JwtAuthGuard, AuthenticatedRequest } from '../auth/guards/jwt-auth.guard';
import { DatasetsService, MAX_UPLOAD_BYTES } from './datasets.service';
import { UploadDatasetDto } from './dto/upload-dataset.dto';

@Controller('datasets')
@UseGuards(JwtAuthGuard)
export class DatasetsController {
  constructor(private readonly datasetsService: DatasetsService) {}

  @Post('upload')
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
    return this.datasetsService.upload(request.user!.id, file, dto.workspaceId, dto.mapping);
  }

  @Get()
  listMine(@Req() request: AuthenticatedRequest) {
    return this.datasetsService.listMine(request.user!.id);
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
  remove(
    @Req() request: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.datasetsService.remove(request.user!.id, id);
  }
}
