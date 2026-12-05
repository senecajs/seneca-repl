# Change log

## 10.0.0 2026-11-20

Seneca 4 support. This release supports Seneca 4 only: Seneca 3 users
stay on `@seneca/repl@9` (9.1.0). Version 9.2.0 was prepared but never
published; its changes are part of this release.

### Seneca 4

* Breaking: `seneca` is a peer dependency with the range `^4.0.0`.
  Seneca 3 is no longer supported.
* Breaking: Node.js 24 or later (`engines.node` `>=24`).
* The close hook is a prior of `sys:seneca,cmd:close`, so
  `seneca.close()` closes the REPL sessions and the TCP port. 9.1.0
  registered it on the Seneca 3 pattern `role:seneca,cmd:close` only:
  on Seneca 4.0.0-rc5 it was never called, so the port stayed open and
  the process did not exit.
* The TCP port is opened in a callback style init function, and the
  close hook is a callback style action. The plugin does not need
  seneca-promisify.
* The option shape is built with the builders of the Seneca instance
  that loads the plugin (`defaults` is a function of `{ valid }`),
  instead of an import of `gubu`, which was not a declared dependency.
  Seneca 4.0.0 validates with shape and rejects option defaults built
  with Gubu.
* The `set` command uses `seneca.util.deep` instead of
  `seneca.util.deepextend`, which Seneca 4 deprecates; they are the same
  function.
* The tests and examples load the entity plugin by its package name,
  `@seneca/entity` ^29.0.0 (a development dependency): seneca-entity 28
  does not load on Seneca 4.0.0.
* The plugin error codes `unknown-repl`, `invalid-status` and
  `invalid-cmd` have messages.

### Fixes

* Each TCP connection gets its own session. Before, every connection
  used the id of the server address, so a second client connected at
  the same time got no session. Closing does not wait for connected
  clients.
* `trace` and `log` wrote to a stream that does not exist, which broke
  the session. They now write to the session's output. `log` toggles
  printing again (as in 5.x), so `log` and `log match` work.
* A message typed while `trace` is on, or one whose reply is empty, now
  ends its response, so neither the client nor `sys:repl,send:cmd`
  waits forever.
* `sys:repl,send:cmd` without an `id` uses the same default id as
  `sys:repl,use:repl` (`<host>~<port>`).
* The Node.js REPL command `.clear` no longer breaks the session: the
  session variables are set up again on the new context.
* Entity command errors include the reason.
* A closed session removes its log listener, and the timer that removes
  it no longer keeps the process alive.
* `seneca-repl`:
  * Responses that arrive in several chunks are joined correctly. The
    client put commas between chunks, which on Node.js 24 made it fail
    to connect (`# ERROR: '{"version":...}',`).
  * A failed first connection and an unknown protocol print
    `# CONNECTION ERROR: <reason>` and exit with code 1; the client used
    to exit silently with code 0.
  * An invalid address prints `# CONNECTION URL ERROR:` instead of
    crashing with a ReferenceError.
  * HTTP request errors are printed (they were lost), and an endpoint
    response that is not JSON is reported instead of crashing the
    client.

### Development

* Tests use `node:test`. New tests for concurrent TCP sessions, close with
  connected clients, the default id, the error codes, `trace`, `log` and
  `.clear`. Tests listen on `127.0.0.1` only and close every instance
  they create. They load plugins by package name, use the `define`
  property for tagged plugin definitions, and no longer load promisify.
* The tests moved from jest 29 to `node:test`. They run directly from
  `test/` and load the plugin from `dist/`, as before, so build first.
  The 11 tests are the same. `toEqual` is `equal` or `deepEqual`,
  `toContain` on a string checks that it is a string that includes the
  part, `toMatch` is `match`, `toBeNull` is `equal` to `null`, and the
  jest timeout of `interaction` is a `timeout` option. The `fail-port`
  test checks the error in the test, after the Seneca error handler has
  passed it on, and a failed check in the socket handler of the `happy`
  test fails the test and closes the instance. `npm test` prints a
  coverage report of `src/` through the source maps of `dist/`, with no
  threshold. jest and the `test-watch` script are removed. The
  repository has an `.nvmrc` that selects Node.js 24.
* TypeScript 5.9 and @types/node 24 (TypeScript 5.4 cannot compile with
  the current Node.js types).
* devDependencies: seneca@^4.0.0, @seneca/entity@^29.0.0 (the entity
  plugin's new name; seneca-entity 28 does not load on Seneca 4.0.0),
  @seneca/entity-util@^4.0.0. Removed seneca-promisify, and the packages
  that no build, test or example uses: @aws-sdk/client-lambda (still
  loaded by the client for `aws:` addresses when installed),
  @seneca/gateway-auth, @seneca/owner, @seneca/user, seneca-doc and
  seneca-mem-store. Removed the `doc` script.
* `npm run maintain` runs the @seneca/maintain checks.
* Removed `.travis.yml`. A GitHub Actions change is provided as a patch
  in `.patches/`.
* The variable that holds the fixed message properties of a new
  delegate is named `fixedmsg`, as in Seneca 4.
* The published package includes `docs/` and `CHANGES.md`.

### Documentation

* Reorganized following [Diátaxis](https://diataxis.fr/): the README is a
  short landing page, and `docs/` has tutorials, how-to guides,
  reference pages, explanations and runnable examples.

## 9.1.0 and earlier

See the [commit history](https://github.com/senecajs/seneca-repl/commits/main)
and the [version 6 release notes](doc/version-6-release-pub.md).
