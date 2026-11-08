import { test } from '@japa/runner'

test.group('HTTP basics', () => {
  test('serves API metadata', async ({ client }) => {
    const response = await client.get('/')

    response.assertStatus(200)
    response.assertBodyContains({
      app: 'Carezone Adoption Center',
      version: '1.0.0',
    })
  })

  test('health endpoint works even when MongoDB is offline', async ({ client }) => {
    const response = await client.get('/health')

    response.assertStatus(200)
    response.assertBodyContains({ status: 'ok' })
  })

  test('returns JSON 404 for unknown routes', async ({ client }) => {
    const response = await client.get('/definitely-not-a-route')

    response.assertStatus(404)
  })

  test('validates login input before touching the database', async ({ client }) => {
    const response = await client.post('/auth/login').json({})

    response.assertStatus(400)
    response.assertBodyContains({ message: 'email and password are required' })
  })

  test('validates registration input before touching the database', async ({ client }) => {
    const response = await client.post('/auth/register').json({})

    response.assertStatus(400)
    response.assertBodyContains({ message: 'fullName, email and password are required' })
  })
})
