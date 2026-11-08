import { defineConfig } from '@adonisjs/static'

/**
 * Serves files from the `public` directory. Uploaded files are written to
 * `public/uploads/<folder>` by UploadsController, so they are reachable at
 * `/uploads/<folder>/<filename>`.
 */
const staticConfig = defineConfig({
  enabled: true,
  etag: true,
  lastModified: true,
  acceptRanges: true,
  cacheControl: true,
  dotFiles: 'ignore',
  maxAge: '1d',
})

export default staticConfig
