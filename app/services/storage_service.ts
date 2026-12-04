import { createHash, createHmac, randomUUID } from 'node:crypto'
import { existsSync, mkdirSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import type { MultipartFile } from '@adonisjs/bodyparser'
import app from '@adonisjs/core/services/app'
import env from '#start/env'

const PRIVATE_FOLDERS = ['proofs'] as const

interface StoredUpload {
  url: string
  file: {
    name: string
    originalName: string
    size: number
    type?: string
    storage: 'local' | 's3'
  }
}

function s3Configured() {
  return Boolean(
    env.get('S3_BUCKET') &&
      env.get('S3_ACCESS_KEY_ID') &&
      env.get('S3_SECRET_ACCESS_KEY') &&
      env.get('S3_ENDPOINT')
  )
}

function sha256(value: string) {
  return createHash('sha256').update(value).digest('hex')
}

function hmac(key: Buffer | string, value: string) {
  return createHmac('sha256', key).update(value).digest()
}

function encodePath(path: string) {
  return path
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/')
}

function s3Location(key: string) {
  const endpoint = new URL(env.get('S3_ENDPOINT')!)
  const bucket = env.get('S3_BUCKET')!
  const forcePathStyle = env.get('S3_FORCE_PATH_STYLE', true)
  const basePath = endpoint.pathname.replace(/\/$/, '')
  const host = forcePathStyle ? endpoint.host : `${bucket}.${endpoint.host}`
  const path = forcePathStyle
    ? `${basePath}/${bucket}/${encodePath(key)}`
    : `${basePath}/${encodePath(key)}`
  return { endpoint, bucket, forcePathStyle, host, path }
}

/** Creates a short-lived AWS Signature V4 URL for an S3-compatible bucket. */
function presignS3(method: 'GET' | 'PUT', key: string, expiresIn = 900) {
  const accessKeyId = env.get('S3_ACCESS_KEY_ID')!
  const secretAccessKey = env.get('S3_SECRET_ACCESS_KEY')!
  const region = env.get('S3_REGION', 'auto')
  const { endpoint, host, path } = s3Location(key)
  const now = new Date()
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '')
  const dateStamp = amzDate.slice(0, 8)
  const scope = `${dateStamp}/${region}/s3/aws4_request`

  const query = new URLSearchParams({
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${accessKeyId}/${scope}`,
    'X-Amz-Date': amzDate,
    'X-Amz-Expires': String(expiresIn),
    'X-Amz-SignedHeaders': 'host',
  })
  const canonicalQuery = [...query.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, value]) => `${encodeURIComponent(name)}=${encodeURIComponent(value)}`)
    .join('&')

  const canonicalRequest = [
    method,
    path,
    canonicalQuery,
    `host:${host}\n`,
    'host',
    'UNSIGNED-PAYLOAD',
  ].join('\n')
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    scope,
    sha256(canonicalRequest),
  ].join('\n')

  const dateKey = hmac(`AWS4${secretAccessKey}`, dateStamp)
  const regionKey = hmac(dateKey, region)
  const serviceKey = hmac(regionKey, 's3')
  const signingKey = hmac(serviceKey, 'aws4_request')
  const signature = createHmac('sha256', signingKey).update(stringToSign).digest('hex')

  return `${endpoint.protocol}//${host}${path}?${canonicalQuery}&X-Amz-Signature=${signature}`
}

function publicS3Url(key: string) {
  const publicBase = env.get('S3_PUBLIC_BASE_URL')?.replace(/\/$/, '')
  if (publicBase) return `${publicBase}/${encodePath(key)}`

  const { endpoint, bucket, forcePathStyle, path } = s3Location(key)
  if (forcePathStyle) return `${endpoint.protocol}//${endpoint.host}${path}`
  return `${endpoint.protocol}//${bucket}.${endpoint.host}${path}`
}

function buildFilename(file: MultipartFile) {
  return `${Date.now()}-${randomUUID()}.${file.extname ?? 'bin'}`
}

async function fileBuffer(file: MultipartFile, filename: string) {
  if (file.tmpPath) {
    return readFile(file.tmpPath)
  }

  const tmpDir = app.makePath('storage', 'tmp')
  mkdirSync(tmpDir, { recursive: true })
  await file.move(tmpDir, { name: filename })
  return readFile(file.filePath!)
}

/**
 * Stores an upload either on the local disk (development) or in an
 * S3-compatible bucket (production). Proofs remain private in both modes.
 */
export async function storeUpload(file: MultipartFile, folder: string): Promise<StoredUpload> {
  const filename = buildFilename(file)
  const isPrivate = PRIVATE_FOLDERS.includes(folder as (typeof PRIVATE_FOLDERS)[number])

  if (s3Configured()) {
    const key = isPrivate ? `proofs/${filename}` : `uploads/${folder}/${filename}`
    const body = await fileBuffer(file, filename)
    const response = await fetch(presignS3('PUT', key), {
      method: 'PUT',
      headers: { 'Content-Type': file.type ?? 'application/octet-stream' },
      body,
    })
    if (!response.ok) {
      throw new Error(`Object storage rejected the upload (${response.status})`)
    }

    return {
      url: isPrivate ? `/proofs/${filename}` : publicS3Url(key),
      file: {
        name: filename,
        originalName: file.clientName,
        size: file.size,
        type: file.type,
        storage: 's3',
      },
    }
  }

  const directory = isPrivate
    ? app.makePath('storage', folder)
    : app.makePath('public', 'uploads', folder)
  mkdirSync(directory, { recursive: true })
  await file.move(directory, { name: filename })

  return {
    url: isPrivate ? `/proofs/${filename}` : `/uploads/${folder}/${filename}`,
    file: {
      name: filename,
      originalName: file.clientName,
      size: file.size,
      type: file.type,
      storage: 'local',
    },
  }
}

/** Reads a private proof from the active storage driver. */
export async function readPrivateObject(filename: string) {
  if (s3Configured()) {
    const response = await fetch(presignS3('GET', `proofs/${filename}`, 120))
    if (!response.ok) return null
    return {
      contents: Buffer.from(await response.arrayBuffer()),
      contentType: response.headers.get('content-type') ?? 'application/octet-stream',
    }
  }

  const filePath = app.makePath('storage', 'proofs', filename)
  if (!existsSync(filePath)) return null
  return { contents: await readFile(filePath), contentType: undefined }
}

export function isDurableStorage() {
  return s3Configured()
}
