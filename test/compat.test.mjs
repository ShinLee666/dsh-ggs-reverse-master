/**
 * Compatibility contract checks for the DSH 0.3 generation.
 *
 * The Host must register its browser RPC through `ctx.connection.rpc.handle`
 * (Connection owns auth, envelope parsing and WebServer routing) and serve the
 * owner-only arena API from that channel. The Client bundle must still load
 * through the current ModuleLoader/React contract and register both slots.
 */
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import vm from 'node:vm'
import assert from 'node:assert/strict'
import { apply } from '../index.js'

const root = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-reverse-compat-'))
try {
  let tool = null
  const promptSections = []
  const channels = []
  const disposers = []
  const services = {
    tools: {
      register(definition) {
        tool = definition
        return () => {}
      },
    },
    systemPrompt: {
      section(definition) {
        promptSections.push(definition)
        return () => {}
      },
    },
    connection: {
      rpc: {
        handle(channel, handler) {
          channels.push({ channel, handler })
          return async () => {}
        },
      },
    },
  }
  const ctx = {
    logger: { info() {}, warn() {} },
    ...services,
    effect(factory) {
      const dispose = factory()
      if (typeof dispose === 'function') disposers.push(dispose)
      return () => {}
    },
    inject(names, callback) {
      // Match Cordis: the callback only runs when every requested service exists.
      if (!names.every(name => services[name] !== undefined)) return
      callback(ctx)
    },
  }

  await apply(ctx, { dataRoot: root })

  // 1. The Host half registers the tool, its prompt section, and one public
  //    Connection RPC channel without depending on WebServer internals.
  assert.ok(tool !== null, 'reverse_master tool was registered')
  assert.equal(tool.name, 'reverse_master')
  assert.ok(promptSections.some(section => section.name === 'reverse-master'))
  assert.equal(channels.length, 1)
  assert.equal(channels[0].channel, '/reverse-master')

  // 2. The channel handler follows the current (endpoint, payload, signal, peer)
  //    contract and returns ConnectionRpcHandlerResult values.
  const { handler } = channels[0]
  const owner = { principal: { kind: 'owner' } }
  const signal = new AbortController().signal
  const init = await handler('init', { name: 'Tester' }, signal, owner)
  assert.equal(init.ok, true)
  assert.equal(init.value.profile.level, 1)
  assert.equal(init.value.state.levels.minLevel, 1)
  assert.equal(init.value.state.levels.maxLevel, 999)

  const state = await handler('state', {}, signal, owner)
  assert.equal(state.ok, true)
  assert.equal(state.value.profile.name, 'Tester')
  assert.ok(state.value.levels.ladder.every(row => row.level <= 999))

  const unknown = await handler('no-such-endpoint', {}, signal, owner)
  assert.equal(unknown.ok, false)
  assert.equal(unknown.error.code, 'reverse-master/not-found')

  // 3. This generic channel is not covered by Gateway remote-access policy, so
  //    the plugin itself enforces owner-only and cancellation admission.
  const forbidden = await handler('state', {}, signal, { principal: { kind: 'guest' } })
  assert.equal(forbidden.ok, false)
  assert.equal(forbidden.error.code, 'reverse-master/forbidden')
  assert.equal(forbidden.value, undefined)
  const aborter = new AbortController()
  aborter.abort()
  const aborted = await handler('state', {}, aborter.signal, owner)
  assert.equal(aborted.ok, false)
  assert.equal(aborted.error.code, 'reverse-master/aborted')

  // 4. The Client bundle loads as a lazy ModuleLoader factory and registers the
  //    global page + sidebar entry with the current slot contract.
  const clientSource = await fs.readFile(new URL('../client.js', import.meta.url), 'utf8')
  let loaderEntry = null
  const browserWindow = {
    __ModuleLoader__: {
      load(entry) {
        loaderEntry = entry
      },
    },
  }
  vm.runInNewContext(clientSource, {
    window: browserWindow,
    localStorage: { getItem: () => null, setItem: () => {} },
    console,
  })
  assert.equal(loaderEntry.id, 'dsh-reverse-master')

  class Component {
    constructor(props) { this.props = props }
    setState() {}
  }
  const React = {
    Component,
    createElement: () => null,
    useCallback: value => value,
    useEffect: () => {},
    useMemo: factory => factory(),
    useRef: value => ({ current: value }),
    useState: value => [typeof value === 'function' ? value() : value, () => {}],
  }
  const client = loaderEntry.factory(name => {
    if (name === 'react') return React
    throw new Error(`unexpected client module: ${name}`)
  })
  assert.ok(client.inject.includes('slots'))
  assert.ok(client.inject.includes('locale'))
  assert.ok(client.inject.includes('connection'))

  const slotRegistrations = []
  const dictionaries = []
  let themeListener = null
  client.apply({
    effect(factory) {
      factory()
      return () => {}
    },
    locale: {
      register(namespace, dicts) {
        dictionaries.push({ namespace, dicts })
        return () => {}
      },
    },
    get(name) {
      if (name === 'theme') return { getTheme: () => ({ active: { colorScheme: 'dark' } }) }
      return undefined
    },
    on(event, listener) {
      if (event === 'theme/change') themeListener = listener
      return () => {}
    },
    slots: {
      inject(name, callback) {
        callback()
        return () => {}
      },
      register(options, component) {
        slotRegistrations.push({ options, component })
        return () => {}
      },
    },
    connection: {
      rpc: {
        call() {
          throw new Error('the Client only calls RPC from its event handlers')
        },
      },
    },
  })

  const main = slotRegistrations.find(entry => entry.options.name === 'main')
  const sidebar = slotRegistrations.find(entry => entry.options.name === 'sidebar.panellist')
  assert.ok(main, 'main panel registration exists')
  assert.equal(main.options.key, 'reverse-master')
  assert.equal(typeof main.component, 'function')
  assert.ok(sidebar, 'sidebar entry registration exists')
  assert.equal(sidebar.options.id, 'reverse-master')
  assert.equal(typeof sidebar.options.label, 'function')
  assert.equal(sidebar.options.label(), '逆向练习')
  assert.equal(typeof themeListener, 'function')

  const namespace = dictionaries.find(entry => entry.namespace === 'reverseMaster')
  assert.ok(namespace, 'locale namespace registered')
  assert.match(namespace.dicts.zh['level.max'], /Lv\.\{level\}/)
  assert.match(namespace.dicts.en['level.max'], /Lv\.\{level\}/)
  assert.match(namespace.dicts.zh['onboard.desc'], /Lv\.999/)
  assert.match(namespace.dicts.en['onboard.desc'], /Lv\.999/)
} finally {
  await fs.rm(root, { recursive: true, force: true })
}

console.log('DSH 0.3 compatibility tests: all assertions passed')
