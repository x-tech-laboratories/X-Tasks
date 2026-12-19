# X-Tasks

## The default database holds the user's real tasks

`~/.config/x-tasks/tasks.db` is the user's live task list, not test data. Every agent and subagent
working in this repo must follow these rules:

- Run tests, screenshots, demos and experiments against a throwaway database: set `X_TASKS_USER_DATA` to a
  folder in the session scratchpad, which then holds its own `tasks.db`, daemon socket and settings.
- Never create sample tasks in, seed, clear, delete from or migrate the default database.
- Do not use the `x-tasks` MCP tools to make test tasks; they write straight into the real database.
  Use them only when the user asks for a change to their own tasks.
- `npm run dev` and `npm run app` open the seeded profile `dev-data/desktop`, never the real database.
  Opening the real one needs `X_TASKS_USER_DATA=~/.config/x-tasks`, which also applies the
  branch's migrations to it. Only do that when the user asks, and first copy `tasks.db` with its
  `-wal` and `-shm` files somewhere safe.

## X-Tech standards

- Read the [X-Tasks Standard](docs/standard.md) before proposing or building a feature. A feature that
  would break one of its rules is not built until the rule is changed, in a pull request of its own.
- Follow the [Application Standard](https://x-tech-laboratories.github.io/standards/application/) and the
  [Design Guidelines](https://x-tech-laboratories.github.io/standards/design/), whose source is `src/content/docs/standards/`
  in [x-tech-laboratories.github.io](https://github.com/x-tech-laboratories/x-tech-laboratories.github.io). Ask before
  changing either, since a change applies to every X-app.
- Use [X-App](https://github.com/x-tech-laboratories/X-App) and Halon ([X-Themes](https://github.com/x-tech-laboratories/X-Themes))
  before writing your own code: check the module table in the X-App README first.
- A feature another app could use belongs in X-App, or Halon for styling, with tests and a README row. If that is out
  of reach, open an issue for it in X-App.
