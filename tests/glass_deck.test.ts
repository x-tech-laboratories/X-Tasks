import { describe, expect, test } from 'vitest'

import { glass_actions, glass_cards, glass_input_of_key, glass_input_of_swipe, step_index, step_list } from '../src/web/glass_deck.ts'
import { make_task } from './fixtures.ts'

describe('the Glass deck', () => {
  test('shows open top tasks, dated ones soonest first, then the rest in list order', () => {
    const tasks = [
      make_task({ id: 'plain', position: 1 }),
      make_task({ id: 'later', due_at: '2026-12-05', position: 2 }),
      make_task({ id: 'sooner', due_at: '2026-12-03T09:00', position: 3 }),
      make_task({ id: 'child', parent_id: 'plain', due_at: '2026-12-01', position: 1 }),
      make_task({ id: 'done', is_done: true, position: 4 }),
      make_task({ id: 'other', position: 5 })
    ]
    expect(glass_cards(tasks, 'due').map((task) => task.id)).toEqual(['sooner', 'later', 'plain', 'other'])
  })

  test('a subtask whose parent is not in the list gets a card of its own', () => {
    const tasks = [make_task({ id: 'orphan', parent_id: 'elsewhere' })]
    expect(glass_cards(tasks, 'due').map((task) => task.id)).toEqual(['orphan'])
  })

  test('steps stay within the deck', () => {
    expect(step_index(0, 3, -1)).toBe(0)
    expect(step_index(2, 3, 1)).toBe(2)
    expect(step_index(1, 3, 1)).toBe(2)
    expect(step_index(0, 0, 1)).toBe(0)
  })

  test('lists wrap around', () => {
    expect(step_list('my_day', 1)).toBe('upcoming')
    expect(step_list('my_day', -1)).toBe('active')
    expect(step_list('active', 1)).toBe('my_day')
    expect(step_list('tag', 1)).toBe('upcoming')
  })

  test('offers Subtasks and Notes only when the task has them', () => {
    expect(glass_actions(make_task({ id: 'bare' }), 0)).toEqual(['done', 'timer', 'tomorrow'])
    expect(glass_actions(make_task({ id: 'full', notes: 'Bring the form' }), 2)).toEqual(['done', 'timer', 'tomorrow', 'subtasks', 'notes'])
  })
})

describe('Glass input', () => {
  test('maps the keys the Glass side sends', () => {
    expect(glass_input_of_key('ArrowRight')).toBe('next')
    expect(glass_input_of_key('ArrowLeft')).toBe('previous')
    expect(glass_input_of_key('Enter')).toBe('select')
    expect(glass_input_of_key('ArrowDown')).toBe('back')
    expect(glass_input_of_key('Escape')).toBe('back')
    expect(glass_input_of_key('PageDown')).toBe('next_list')
    expect(glass_input_of_key('Home')).toBe('home')
    expect(glass_input_of_key('a')).toBeNull()
  })

  test('reads drags as taps and swipes', () => {
    expect(glass_input_of_swipe(5, 3, 1)).toBe('select')
    expect(glass_input_of_swipe(-120, 10, 1)).toBe('next')
    expect(glass_input_of_swipe(120, 10, 1)).toBe('previous')
    expect(glass_input_of_swipe(10, 140, 1)).toBe('back')
    expect(glass_input_of_swipe(-120, 0, 2)).toBe('next_list')
    expect(glass_input_of_swipe(2, 2, 2)).toBeNull()
  })
})
