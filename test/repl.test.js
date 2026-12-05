/* Copyright (c) 2012-2019 Richard Rodger, Wyatt Preul, and other contributors, MIT License */
'use strict'

const tmx = parseInt(process.env.TIMEOUT_MULTIPLIER, 10) || 1

const { describe, it } = require('node:test')
const assert = require('node:assert/strict')

const Util = require('util')
const Net = require('net')

// const Lab = require('@hapi/lab')
// const Code = require('@hapi/code')
// const PluginValidator = require('seneca-plugin-validator')

const Plugin = require('..')

const Seneca = require('seneca')

// const lab = (exports.lab = Lab.script())
// const describe = lab.describe
// const it = lab.it
// const expect = Code.expect

const { Cmds } = Plugin

describe('repl', function () {
  it('start', async function () {
    const si = Seneca().test()

    await si.use(Plugin).ready()

    await si.close()
  })

  it('multiple', async function () {
    const si = Seneca().test()

    await si
      .use(
        { tag: 'a', define: Plugin },
        { host: '127.0.0.1', port: 60606, depth: 1 },
      )
      .use(
        { tag: 'b', define: Plugin },
        { host: '127.0.0.1', port: 50505, depth: 1 },
      )
      .ready()

    await si.close()
  })

  it('fail-port', async function () {
    const si = Seneca({
      timeout: 555,
      error: {
        identify: function identifyError(e) {
          return (
            e instanceof Error ||
            Object.prototype.toString.call(e) === '[object Error]'
          )
        },
      },
      legacy: false,
      debug: { undead: true },
    })
      // .test('print')
      .quiet()

    try {
      // The error handler only passes the error on: a failed check inside
      // it would not reach the test.
      const err = await new Promise((resolve, reject) => {
        si.error(resolve)
          .use(
            { tag: 'a', define: Plugin },
            { host: '127.0.0.1', port: 60606, depth: 1 },
          )
          .use(
            { tag: 'b', define: Plugin },
            { host: '127.0.0.1', port: 60606, depth: 1 },
          )
          // .use('..$a', { host: '127.0.0.1', port: 60606, depth: 1 })
          // .use('..$b', { host: '127.0.0.1', port: 60606, depth: 1 })
          .ready(reject)
      })
      assertIncludes(err.message, 'EADDRINUSE')
    } finally {
      await si.close()
    }
  })

  it('cmd_get', async function () {
    const si = Seneca({ tag: 'foo' }).test()
    try {
      Cmds.GetCmd({
        name: 'get',
        argstr: 'tag',
        context: { seneca: si },
        options: {},
        respond: (err, out) => {
          assert.equal(err, null)
          assert.equal(out, 'foo')
        },
      })
    } finally {
      await si.close()
    }
  })

  it('cmd_depth', async function () {
    const si = Seneca().test()
    try {
      Cmds.DepthCmd({
        name: 'depth',
        argstr: '4',
        context: { seneca: si },
        options: {},
        respond: (err, out) => {
          assert.equal(err, null)
          assert.equal(out, 'Inspection depth set to 4')
        },
      })
    } finally {
      await si.close()
    }
  })

  it('cmd_data', async function () {
    const si = Seneca({ tag: 'foo' }).test()
    try {
      Cmds.DataCmd({
        name: 'get',
        argstr: 'foo',
        context: { seneca: si, foo: { x: 1 } },
        options: {},
        respond: (err, out) => {
          assert.equal(err, null)
          assert.equal(out, '{"x":1}')
        },
      })
    } finally {
      await si.close()
    }
  })

  it('happy', async function () {
    const si = await Seneca().test().use(Plugin, { port: 0 }).ready()

    const addr = si.export('repl/address')
    // console.log('ADDR', addr)

    let concheck = (good, bad) => {
      let result = ''
      let first = true
      const sock = Net.connect(addr.port, addr.host)
      sock
        .on('error', (err) => {
          // console.log('QQQ bad', err)
          bad(err)
        })
        .on('connect', () => {
          // console.log('QQQ connect')
          sock.write('hello\n')
        })
        .on('data', function (data) {
          // console.log('QQQ data')
          result = data.toString('ascii')
          // console.log('R=',result)

          // A failed check in this handler rejects the test, and closes
          // the instance so that the process exits.
          try {
            assertIncludes(result, 'version')

            if (!first) {
              // console.log(result)
              assertIncludes(result, 'seneca')
            }
          } catch (err) {
            sock.destroy()
            return si.close(() => bad(err))
          }

          if (first) {
            setTimeout(function () {
              first = false
              sock.write('this\n')
            }, 50 * tmx)
          } else {
            // sock.write('seneca.quit\n')
            sock.destroy()
            sock.removeAllListeners('data')
            good()
          }
        })
    }

    return new Promise((good, bad) => {
      concheck(() => {
        // console.log('AAA')
        concheck(() => {
          // console.log('BBB')
          si.close(good)
        }, bad)
      }, bad)
    })
  })

  it('cmd-msg', async function () {
    let si = await Seneca().test().use(Plugin, { port: 0 }).ready()

    let replres0 = await si.post('sys:repl,use:repl', { id: 'foo' })

    // console.log(replres0)
    assert.equal(replres0.ok, true)

    let res = await si.post('sys:repl,send:cmd', {
      id: 'foo',
      cmd: '1+2', // newline not required
    })

    assert.equal(res.out, '3\n')

    res = await si.post('sys:repl,send:cmd', {
      id: 'foo',
      cmd: 'sys:repl,echo:true,x:1\n',
    })

    // console.log('RES0',res)
    assert.equal(
      res.out,
      "{ sys: 'repl', echo: true, x: 1, 'repl$': true, 'fatal$': false }\n",
    )

    res = await si.post('sys:repl,send:cmd', {
      id: 'foo',
      cmd: 'sys:repl,echo:true,x:2\n',
    })

    // console.log('RES1',res)
    assert.equal(
      res.out,
      "{ sys: 'repl', echo: true, x: 2, 'repl$': true, 'fatal$': false }\n",
    )

    let replres1 = await si.post('sys:repl,use:repl', { id: 'foo' })

    // console.log(replres1)
    assert.equal(replres1.ok, true)

    res = await si.post('sys:repl,send:cmd', {
      id: 'foo',
      cmd: 'sys:repl,echo:true,x:11\n',
    })

    // console.log('RES2',res)
    assert.equal(
      res.out,
      "{ sys: 'repl', echo: true, x: 11, 'repl$': true, 'fatal$': false }\n",
    )

    res = await si.post('sys:repl,send:cmd', {
      id: 'foo',
      cmd: 'sys:repl,echo:true,x:22\n',
    })

    // console.log('RES3',res)
    assert.equal(
      res.out,
      "{ sys: 'repl', echo: true, x: 22, 'repl$': true, 'fatal$': false }\n",
    )

    let replres2 = await si.post('sys:repl,use:repl', { id: 'bar' })

    // console.log(replres1)
    assert.equal(replres2.ok, true)

    res = await si.post('sys:repl,send:cmd', {
      id: 'bar',
      cmd: 'sys:repl,echo:true,x:111\n',
    })

    // console.log('RES2',res)
    assert.equal(
      res.out,
      "{ sys: 'repl', echo: true, x: 111, 'repl$': true, 'fatal$': false }\n",
    )

    res = await si.post('sys:repl,send:cmd', {
      id: 'bar',
      cmd: 'sys:repl,echo:true,x:222\n',
    })

    // console.log('RES3',res)
    assert.equal(
      res.out,
      "{ sys: 'repl', echo: true, x: 222, 'repl$': true, 'fatal$': false }\n",
    )

    await si.close()
  })

  it('msg-default-id-and-errors', async function () {
    const si = Seneca().test().quiet()
    await new Promise((resolve) =>
      si.use(Plugin, { listen: false }).ready(resolve),
    )

    try {
      // Without an id, both messages use <host>~<port>.
      const created = await si.post('sys:repl,use:repl')
      assert.equal(created.repl.id, '127.0.0.1~30303')

      const res = await si.post('sys:repl,send:cmd', { cmd: '40+2' })
      assert.deepEqual(res, { ok: true, out: '42\n' })

      let err = null
      try {
        await si.post('sys:repl,send:cmd', { id: 'nope', cmd: '1' })
      } catch (e) {
        err = e
      }
      assert.equal(err.code, 'unknown-repl')
      assertIncludes(err.message, 'REPL instance not found: nope.')

      err = null
      try {
        await si.post('sys:repl,add:cmd', { name: 'bad' })
      } catch (e) {
        err = e
      }
      assert.equal(err.code, 'invalid-cmd')

      // A session that has ended is not open.
      created.repl.input.end()
      await new Promise((resolve) => setTimeout(resolve, 50))
      err = null
      try {
        await si.post('sys:repl,send:cmd', { cmd: '1' })
      } catch (e) {
        err = e
      }
      assert.equal(err.code, 'invalid-status')
    } finally {
      await si.close()
    }
  })

  it('two-clients', async function () {
    const si = Seneca().test()
    await new Promise((resolve) => si.use(Plugin, { port: 0 }).ready(resolve))
    const addr = si.export('repl/address')

    // Send one line, resolve with the response (text before the NUL).
    function client() {
      const sock = Net.connect(addr.port, addr.host)
      let buf = ''
      let pending = []
      sock.on('data', (chunk) => {
        buf += chunk.toString()
        let end
        while (-1 !== (end = buf.indexOf('\0'))) {
          const res = buf.substring(0, end)
          buf = buf.substring(end + 1)
          pending.shift()(res)
        }
      })
      return {
        sock,
        closed: new Promise((resolve) => sock.on('close', resolve)),
        send: (line) =>
          new Promise((resolve) => {
            pending.push(resolve)
            sock.write(line + '\n')
          }),
      }
    }

    const c1 = client()
    const c2 = client()

    try {
      assertIncludes(await c1.send('hello'), 'version')
      assertIncludes(await c2.send('hello'), 'version')

      // Each connection has its own session.
      assert.equal(await c1.send('v = 1'), '1\n')
      assert.equal(await c2.send('typeof v'), "'undefined'\n")
    } finally {
      // Closing while both clients are connected must not wait for them.
      await si.close()
    }

    await Promise.all([c1.closed, c2.closed])
  })

  it(
    'interaction',
    { timeout: 19999 * tmx },
    async function () {
      return new Promise((good, bad) => {
        Seneca({ legacy: false })
          // .test()
          .quiet()
          // By package name: Seneca tries the prefix seneca- first, so
          // 'entity' would load seneca-entity (28 does not load on Seneca 4)
          // wherever it is installed. @seneca/entity-util 4 no longer has a
          // seneca-entity peer dependency that would install it.
          .use('@seneca/entity')
          .use('@seneca/entity-util', { when: { active: true } })
          .add('a:1', function (msg, reply) {
            reply({ x: msg.x })
          })
          .add('e:1', function (msg, reply) {
            reply(new Error('eek'))
          })
          .use('..', { port: 0 })

          .act('sys:repl,add:cmd', {
            name: 'foo',
            // action: function (cmd, argtext, context, options, respond) {
            action: function (spec) {
              return spec.respond(null, 'FOO:' + spec.argstr)
            },
          })

          .ready(function () {
            let si = this

            var addr = this.export('repl/address')
            var sock = Net.connect(addr.port, addr.host)

            var result
            sock.on('data', function (buffer) {
              result += buffer.toString('ascii')
            })

            // NOTE: \n needed at end
            var conversation = [
              {
                send: 'console.log(this)\n',
                expect: '{',
              },

              {
                send: 'set foo.bar 1\nseneca.options().foo\n',
                expect: 'bar',
              },
              {
                send: 'set zed qazwsxedcrfv\n',
                expect: '',
              },
              {
                send: 'get zed\n',
                expect: 'qazwsxedcrfv',
              },
              {
                send: 'list\n',
                expect: "{ cmd: 'close', sys: 'seneca' }",
              },
              {
                send: 'stats\n',
                expect: 'start',
              },
              {
                send: 'list\n',
                expect: "sys: 'seneca'",
              },
              {
                send: 'a:1,x:2\n',
                expect: 'x: 2',
              },
              {
                send: 'last\n',
                expect: 'x: 2',
              },
              {
                send: 'alias a1x3 a:1,x:3\n',
                // expect: 'seneca',
                expect: '',
              },
              {
                send: 'a1x3\n',
                expect: 'x: 3',
              },
              {
                send: 'e:1\n',
                expect: 'eek',
              },
              {
                send: 'foo bar\n',
                expect: 'FOO: bar',
              },
              {
                send: 'a=1\n',
                expect: '1',
              },
              {
                send: 'a:`$.a`,x:2\n',
                expect: 'x: 2',
              },
              {
                send: '1+1\n',
                expect: '2',
              },
              {
                send: 'save$ foo x:1\n',
                expect: /Entity.*x: 1/s,
              },
              {
                send: 'save$ foo x:2\n',
                expect: /Entity.*x: 2/s,
              },
              {
                send: 'list$ foo\n',
                expect: /Entity.*x: 1.*x: 2/s,
              },
              {
                send: 'b={x:1}\n',
                expect: '{ x: 1 }',
              },
              {
                send: 'data b\n',
                expect: '{"x":1}',
              },
              {
                send: 'a:1,x:2\n',
                expect: 'x: 2',
              },
              {
                send: 'trace\n',
                expect: '',
              },
              {
                send: 'a:1,x:4\n',
                expect: /IN .*a: 1.*x: 4.*OUT .*x: 4/s,
              },
              {
                send: 'trace\n',
                expect: '',
              },
              {
                send: 'log\n',
                expect: '',
              },
              {
                send: 'a:1,x:5\n',
                expect: /LOG: .*x: 5/s,
              },
              {
                send: 'log\n',
                expect: '',
              },
              {
                send: 'a:1,x:6\n',
                expect: 'x: 6',
              },
              {
                send: '.clear\n',
                expect: 'Clearing context',
              },
              {
                send: 'typeof seneca\n',
                expect: "'object'",
              },
              {
                send: 'a:1,x:7\n',
                expect: 'x: 7',
              },
            ]

            // Close the instance on failure too, so that the process exits.
            function fail(err) {
              sock.destroy()
              si.close(() => bad(err))
            }

            function nextStep() {
              var step = conversation.shift()
              if (!step) {
                sock.destroy()
                return si.close(good)
              }

              result = ''

              sock.write(step.send)
              setTimeout(function () {
                try {
                  if (null != step.expect) {
                    if ('string' === typeof step.expect) {
                      assertIncludes(result, step.expect)
                    } else if (step.expect instanceof RegExp) {
                      assert.match(result, step.expect)
                    }
                  }
                } catch (err) {
                  return fail(err)
                }
                nextStep()
              }, 222 * tmx)
            }

            sock.write('hello\n')
            setTimeout(function () {
              try {
                assertIncludes(result, 'version')
              } catch (err) {
                return fail(err)
              }
              nextStep()
            }, 222 * tmx)
          })
      })
    },
  )
})


// What jest's toContain checked on a string: text is a string that
// includes part.
function assertIncludes(text, part) {
  assert.equal(typeof text, 'string')
  assert.ok(
    text.includes(part),
    JSON.stringify(text) + ' does not include ' + JSON.stringify(part),
  )
}
