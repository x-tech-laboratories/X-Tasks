import { describe, expect, test } from 'vitest'

import type { Tag, Task } from '../src/shared/tasks.ts'
import { group_by_tag, grouping_choices, grouping_level, grouping_tag_group, grouping_without_level, heading_tags, tag_grouping, tag_levels } from '../src/web/grouping.ts'
import type { TaskNode } from '../src/web/views.ts'
import { make_group, make_tag, make_task } from './fixtures.ts'

// ============================================================================
// Setup
// ============================================================================

const area = make_group({ id: 'area', name: 'Area' })
const project = make_group({ id: 'project', name: 'Project' })
const work = make_tag({ id: 'work', group_id: 'area', name: 'Work', position: 0 })
const clients = make_tag({ id: 'clients', group_id: 'area', name: 'Clients', parent_id: 'work', position: 0 })
const acme = make_tag({ id: 'acme', group_id: 'area', name: 'Acme', parent_id: 'clients', position: 0 })
const globex = make_tag({ id: 'globex', group_id: 'area', name: 'Globex', parent_id: 'clients', position: 1 })
const home = make_tag({ id: 'home', group_id: 'area', name: 'Home', position: 1 })
const kitchen = make_tag({ id: 'kitchen', group_id: 'project', name: 'Kitchen' })
const tags = [work, clients, acme, globex, home, kitchen]

const node_of = (task: Task): TaskNode => ({ task, children: [] })
const tags_of = (task: Task): Tag[] => tags.filter((tag) => task.tag_ids.includes(tag.id))

function headings(tasks: Task[], level: number): [string, string[]][] {
  return group_by_tag(tasks.map(node_of), area, tags, tags_of, level).map((group) => [group.label, group.nodes.map((node) => node.task.id)])
}

// ============================================================================
// Grouping values
// ============================================================================

describe('grouping values', () => {
  test('name the top level without a number and deeper levels with one', () => {
    expect([tag_grouping('area', 1), tag_grouping('area', 3)]).toEqual(['group:area', 'group:area:3'])
  })

  test('read back the group and the level', () => {
    expect(grouping_tag_group('group:area:3', [area, project])).toBe(area)
    expect(grouping_tag_group('group:area', [area, project])).toBe(area)
    expect(grouping_tag_group('group:gone:2', [area, project])).toBeNull()
    expect(grouping_tag_group('date', [area, project])).toBeNull()
    expect([grouping_level('group:area:3'), grouping_level('group:area'), grouping_level('date')]).toEqual([3, 1, 1])
    expect([grouping_without_level('group:area:3'), grouping_without_level('none')]).toEqual(['group:area', 'none'])
  })

  test('offer each deeper level of a nested group only when its tags are given', () => {
    expect(grouping_choices([area, project]).map((choice) => choice.label)).toEqual(['Ungrouped', 'By date', 'By Area', 'By Project'])
    expect(grouping_choices([area, project], tags).map((choice) => choice.value)).toEqual(['none', 'date', 'group:area', 'group:area:2', 'group:area:3', 'group:project'])
    expect(grouping_choices([area], tags).at(-1)!.label).toBe('By Area, level 3')
  })
})

// ============================================================================
// Levels
// ============================================================================

describe('tag levels', () => {
  test('count how deep the group nests', () => {
    expect([tag_levels(area, tags), tag_levels(project, tags), tag_levels(make_group({ id: 'empty' }), tags)]).toEqual([3, 1, 1])
  })

  test('give headings to the tags no deeper than the level, in sidebar order', () => {
    expect(heading_tags(area, tags, 1).map((tag) => tag.id)).toEqual(['work', 'home'])
    expect(heading_tags(area, tags, 2).map((tag) => tag.id)).toEqual(['work', 'clients', 'home'])
  })
})

describe('group_by_tag', () => {
  const at_acme = make_task({ id: 'at_acme', tag_ids: ['acme'] })
  const at_both_clients = make_task({ id: 'at_both_clients', tag_ids: ['acme', 'globex'] })
  const at_work = make_task({ id: 'at_work', tag_ids: ['work'] })
  const at_home = make_task({ id: 'at_home', tag_ids: ['home', 'kitchen'] })
  const untagged = make_task({ id: 'untagged', tag_ids: ['kitchen'] })
  const tasks = [at_acme, at_both_clients, at_work, at_home, untagged]

  test('rolls deeper tags up into their top tag, listing a task once', () => {
    expect(headings(tasks, 1)).toEqual([
      ['Work', ['at_acme', 'at_both_clients', 'at_work']],
      ['Home', ['at_home']],
      ['No Area', ['untagged']]
    ])
  })

  test('keeps a task tagged above the level under its own tag', () => {
    expect(headings(tasks, 2)).toEqual([
      ['Work', ['at_work']],
      ['Work › Clients', ['at_acme', 'at_both_clients']],
      ['Home', ['at_home']],
      ['No Area', ['untagged']]
    ])
  })

  test('gives every tag its own heading at the deepest level', () => {
    expect(headings(tasks, 3)).toEqual([
      ['Work', ['at_work']],
      ['Work › Clients › Acme', ['at_acme', 'at_both_clients']],
      ['Work › Clients › Globex', ['at_both_clients']],
      ['Home', ['at_home']],
      ['No Area', ['untagged']]
    ])
  })
})
