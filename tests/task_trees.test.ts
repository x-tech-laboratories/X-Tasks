import { afterEach, describe, expect, test } from 'vitest'

import { repeating_ancestor_of } from '../src/shared/streaks.ts'
import { task_and_ancestors } from '../src/shared/tasks.ts'
import { make_task } from './fixtures.ts'
import { close_test_database, open_test_database, store } from './store.ts'

afterEach(() => close_test_database())

// ============================================================================
// Ancestors
// ============================================================================

describe('a task and the tasks above it', () => {
  const tasks = [
    make_task({ id: 'routine', recurrence: 'every day' }),
    make_task({ id: 'step', parent_id: 'routine' }),
    make_task({ id: 'detail', parent_id: 'step' }),
    make_task({ id: 'loose' })
  ]
  const task = (id: string) => tasks.find((each) => each.id === id)!

  test('lists the task first, then each parent up to the top', () => {
    expect(task_and_ancestors(task('detail'), tasks).map((each) => each.id)).toEqual(['detail', 'step', 'routine'])
  })

  test('finds the closest repeating task above, never the task itself, and none for a top task', () => {
    expect(repeating_ancestor_of(task('detail'), tasks)?.id).toBe('routine')
    expect(repeating_ancestor_of(task('routine'), tasks)).toBeNull()
    expect(repeating_ancestor_of(task('loose'), tasks)).toBeNull()
  })

  test('stops at a loop of parents', () => {
    const looped = [make_task({ id: 'a', parent_id: 'b' }), make_task({ id: 'b', parent_id: 'a' })]
    expect(task_and_ancestors(looped[0]!, looped).map((each) => each.id)).toEqual(['a', 'b'])
    expect(repeating_ancestor_of(looped[0]!, looped)).toBeNull()
  })
})

// ============================================================================
// Listing
// ============================================================================

describe('listing tasks', () => {
  test('gives each task every tag and link it holds', () => {
    open_test_database()
    const first = store.add_task('First', null, [], null)
    const second = store.add_task('Second', null, [], null)
    const group = store.add_tag_group('Context', false)
    const tags = [store.add_tag('Home', group.id, null, null, null, null, true), store.add_tag('Phone', group.id, null, null, null, null, true)]
    for (const tag of tags) store.tag_task(first.id, tag.id)
    store.link_tasks(first.id, second.id, 'waits_on')

    const listed = store.list_tasks()
    const listed_first = listed.find((each) => each.id === first.id)!
    expect([...listed_first.tag_ids].sort()).toEqual(tags.map((tag) => tag.id).sort())
    expect(listed_first.links).toEqual([{ other_id: second.id, relationship_id: 'waits_on' }])
    expect(listed.find((each) => each.id === second.id)!.tag_ids).toEqual([])
  })
})
