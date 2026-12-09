import { afterEach, beforeEach, describe, expect, test } from 'vitest'

import { EMPTY_RULE } from '../src/shared/tasks.ts'
import { close_test_database, open_test_database, store } from './store.ts'

beforeEach(() => {
  open_test_database()
})

afterEach(() => {
  close_test_database()
})

function plain_tag(name: string, group_id: string, parent_id: string | null = null) {
  return store.add_tag(name, group_id, parent_id, null, null, null, true)
}

function tag_ids_of(task_id: string): string[] {
  return [...store.list_tasks().find((task) => task.id === task_id)!.tag_ids].sort()
}

// ============================================================================
// Moving a tag into another group
// ============================================================================

describe('moving a tag into another group', () => {
  test('takes its sub-tags along and keeps the tasks that hold them', () => {
    const from = store.add_tag_group('Places', false)
    const to = store.add_tag_group('Context', false)
    const town = plain_tag('Town', from.id)
    const shop = plain_tag('Shop', from.id, town.id)
    const task = store.add_task('Buy milk', null, [], null)
    store.tag_task(task.id, shop.id)

    store.move_tag(town.id, null, 5, to.id)

    const moved = store.list_tags().filter((tag) => tag.id === town.id || tag.id === shop.id)
    expect(moved.map((tag) => tag.group_id)).toEqual([to.id, to.id])
    expect(moved.find((tag) => tag.id === shop.id)!.parent_id).toBe(town.id)
    expect(tag_ids_of(task.id)).toEqual([shop.id])
  })

  test('moves a rule tag between rule groups, rule and all', () => {
    const from = store.add_tag_group('Soon', true)
    const to = store.add_tag_group('Views', true)
    const rule = { ...EMPTY_RULE }
    const due = store.add_tag('Due', from.id, null, rule, null, null, true)
    const anchor = store.add_tag('Late', to.id, null, rule, null, null, true)

    store.move_tag(due.id, anchor.id, 1, to.id)

    expect(store.list_tags().find((tag) => tag.id === due.id)).toMatchObject({ group_id: to.id, parent_id: anchor.id, rule })
  })

  test('refuses a group of the other kind', () => {
    const plain = store.add_tag_group('Context', false)
    const rules = store.add_tag_group('Views', true)
    const home = plain_tag('Home', plain.id)

    expect(() => store.move_tag(home.id, null, 1, rules.id)).toThrow(/its own kind/)
    expect(store.list_tags().find((tag) => tag.id === home.id)!.group_id).toBe(plain.id)
  })

  test('refuses a parent outside the group', () => {
    const from = store.add_tag_group('Places', false)
    const to = store.add_tag_group('Context', false)
    const town = plain_tag('Town', from.id)
    const other = plain_tag('Other', from.id)

    expect(() => store.move_tag(town.id, other.id, 1, to.id)).toThrow(/not in group/)
  })

  test('into a one-tag-per-task group, the moved tag wins over the tag a task held there', () => {
    const from = store.add_tag_group('Places', false)
    const to = store.add_tag_group('Phase', false)
    store.update_tag_group(to.id, 'Phase', false, true)
    const now = plain_tag('Now', to.id)
    const town = plain_tag('Town', from.id)
    const shop = plain_tag('Shop', from.id, town.id)
    const both = store.add_task('Both', null, [], null)
    const untouched = store.add_task('Untouched', null, [], null)
    store.tag_task(both.id, now.id)
    store.tag_task(both.id, town.id)
    store.tag_task(both.id, shop.id)
    store.tag_task(untouched.id, now.id)

    store.move_tag(town.id, null, 2, to.id)

    expect(tag_ids_of(both.id)).toEqual([town.id])
    expect(tag_ids_of(untouched.id)).toEqual([now.id])
  })
})
