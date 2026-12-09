import 'reflect-metadata';
import { Body, Controller, Get, Module, Post } from '@nestjs/common';
import { APP_INTERCEPTOR, APP_PIPE, NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import {
  cleanupOpenApiDoc,
  createZodDto,
  ZodResponse,
  ZodSerializerInterceptor,
  ZodValidationPipe,
} from 'nestjs-zod';
import { z } from 'zod';

export class CreateBookDto extends createZodDto(
  z.object({
    title: z.string().min(1).describe('The title of the book'),
  }),
) {}

export class BookDto extends createZodDto(
  z.object({
    id: z.string(),
    title: z.string(),
  }),
) {}

@Controller('books')
export class BookController {
  @Post()
  @ZodResponse({ type: BookDto, status: 201 })
  create(@Body() body: CreateBookDto) {
    return { id: '1', title: body.title };
  }

  @Get()
  @ZodResponse({ type: [BookDto] })
  list() {
    // `internal` must be stripped by the ZodSerializerInterceptor
    return [{ id: '1', title: 'Dune', internal: 'secret' }];
  }
}

@Module({
  controllers: [BookController],
  providers: [
    { provide: APP_PIPE, useClass: ZodValidationPipe },
    { provide: APP_INTERCEPTOR, useClass: ZodSerializerInterceptor },
  ],
})
export class AppModule {}

export async function createApp() {
  const app = await NestFactory.create(AppModule, { logger: false });
  const doc = cleanupOpenApiDoc(
    SwaggerModule.createDocument(app, new DocumentBuilder().build()),
  );
  return { app, doc };
}
