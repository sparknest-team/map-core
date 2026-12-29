#!/usr/bin/env node
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { createMapCoreMcpServer } from './server.mjs'

const { server } = createMapCoreMcpServer()
await server.connect(new StdioServerTransport())
