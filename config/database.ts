import env from '../start/env.js'

export default {
  connection: env.get('MONGODB_CONNECTION', 'mongodb://localhost:27017/carezone'),
}
