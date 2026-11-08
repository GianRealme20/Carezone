import { test } from '@japa/runner'
import { buildPaginationMeta, parsePagination } from '../../app/helpers/pagination.js'

test.group('Pagination', () => {
  test('is opt-in when page/limit are absent', ({ assert }) => {
    assert.isNull(parsePagination({}))
    assert.isNull(parsePagination({ status: 'pending' }))
  })

  test('uses page and limit when provided', ({ assert }) => {
    assert.deepEqual(parsePagination({ page: '3', limit: '10' }), {
      page: 3,
      limit: 10,
      skip: 20,
    })
  })

  test('defaults missing values and clamps invalid input', ({ assert }) => {
    assert.deepEqual(parsePagination({ page: '2' }), { page: 2, limit: 20, skip: 20 })
    assert.deepEqual(parsePagination({ limit: '500' }), { page: 1, limit: 100, skip: 0 })
    assert.deepEqual(parsePagination({ page: '0', limit: '-5' }), {
      page: 1,
      limit: 1,
      skip: 0,
    })
    assert.deepEqual(parsePagination({ page: 'abc', limit: 'xyz' }), {
      page: 1,
      limit: 20,
      skip: 0,
    })
  })

  test('builds metadata for the response', ({ assert }) => {
    assert.deepEqual(buildPaginationMeta(45, { page: 2, limit: 20, skip: 20 }), {
      page: 2,
      limit: 20,
      total: 45,
      totalPages: 3,
      hasNextPage: true,
      hasPreviousPage: true,
    })

    assert.deepEqual(buildPaginationMeta(0, { page: 1, limit: 20, skip: 0 }), {
      page: 1,
      limit: 20,
      total: 0,
      totalPages: 0,
      hasNextPage: false,
      hasPreviousPage: false,
    })
  })
})
