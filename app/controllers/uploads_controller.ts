import type { HttpContext } from '@adonisjs/core/http'
import User from '../models/user.js'
import { currentUserId, isStaff, sanitizeUser } from '../helpers/auth.js'
import { isDurableStorage, readPrivateObject, storeUpload } from '../services/storage_service.js'

const UPLOAD_FOLDERS = ['animals', 'reports', 'proofs', 'avatars'] as const

const FILE_OPTIONS: { size: string; extnames: string[] } = {
  size: '5mb',
  extnames: ['jpg', 'jpeg', 'png', 'webp', 'gif'],
}

export default class UploadsController {
  /**
   * Uploads one file under `public/uploads/<folder>` and returns its public
   * URL. Send a multipart/form-data request with:
   *  - file:   the binary file
   *  - folder: animals | reports | proofs | avatars (default: animals)
   */
  async store(ctx: HttpContext) {
    const folder = String(ctx.request.input('folder', 'animals'))
    if (!UPLOAD_FOLDERS.includes(folder as (typeof UPLOAD_FOLDERS)[number])) {
      return ctx.response.badRequest({
        message: `folder must be one of: ${UPLOAD_FOLDERS.join(', ')}`,
      })
    }

    const file = ctx.request.file('file', FILE_OPTIONS)
    if (!file) {
      return ctx.response.badRequest({ message: 'file is required (multipart field name: file)' })
    }
    if (!file.isValid) {
      return ctx.response.badRequest({ message: 'Invalid file', errors: file.errors })
    }

    const uploaded = await storeUpload(file, folder)
    return ctx.response.created(uploaded)
  }

  /**
   * Uploads up to 10 images in one request. Multipart field name: files.
   * Useful for animal galleries and stray reports.
   */
  async storeMultiple(ctx: HttpContext) {
    const folder = String(ctx.request.input('folder', 'animals'))
    if (!UPLOAD_FOLDERS.includes(folder as (typeof UPLOAD_FOLDERS)[number])) {
      return ctx.response.badRequest({
        message: `folder must be one of: ${UPLOAD_FOLDERS.join(', ')}`,
      })
    }

    const files = ctx.request.files('files', FILE_OPTIONS)
    if (!files.length) {
      return ctx.response.badRequest({
        message: 'At least one file is required (multipart field name: files)',
      })
    }
    if (files.length > 10) {
      return ctx.response.badRequest({ message: 'A maximum of 10 files can be uploaded at once' })
    }

    const invalid = files.filter((file) => !file.isValid)
    if (invalid.length) {
      return ctx.response.badRequest({
        message: 'One or more files are invalid',
        errors: invalid.map((file) => ({ file: file.clientName, errors: file.errors })),
      })
    }

    const uploads = await Promise.all(files.map((file) => storeUpload(file, folder)))
    return ctx.response.created({
      urls: uploads.map((upload) => upload.url),
      files: uploads,
    })
  }

  /**
   * Uploads the signed-in user's avatar and saves the URL on the user.
   */
  async avatar(ctx: HttpContext) {
    const file = ctx.request.file('file', { ...FILE_OPTIONS, size: '2mb' })
    if (!file) {
      return ctx.response.badRequest({ message: 'file is required (multipart field name: file)' })
    }
    if (!file.isValid) {
      return ctx.response.badRequest({ message: 'Invalid file', errors: file.errors })
    }

    const userId = currentUserId(ctx)
    if (!userId) {
      return ctx.response.unauthorized({ message: 'Not authenticated' })
    }

    const uploaded = await storeUpload(file, 'avatars')
    const user = await User.findByIdAndUpdate(userId, { avatar: uploaded.url }, { new: true })

    return ctx.response.created({ ...uploaded, user: sanitizeUser(user) })
  }

  /**
   * Serves a private proof-of-payment file. Proofs are stored outside the
   * `public` directory (or in private object storage), so this authenticated
   * staff-only route is the only way to read them.
   */
  async showProof(ctx: HttpContext) {
    if (!isStaff(ctx)) {
      return ctx.response.forbidden({ message: 'Only staff and admins can view payment proofs' })
    }

    const filename = String(ctx.params.filename ?? '')
    if (!/^[A-Za-z0-9._-]+$/.test(filename)) {
      return ctx.response.badRequest({ message: 'Invalid file name' })
    }

    const object = await readPrivateObject(filename)
    if (!object) {
      return ctx.response.notFound({ message: 'File not found' })
    }

    if (object.contentType) ctx.response.header('Content-Type', object.contentType)
    ctx.response.header('Cache-Control', 'private, no-store')
    return ctx.response.send(object.contents)
  }

  /** Exposes the active storage mode to admins without revealing credentials. */
  async storageStatus(ctx: HttpContext) {
    return ctx.response.ok({
      durable: isDurableStorage(),
      driver: isDurableStorage() ? 's3' : 'local',
    })
  }
}
