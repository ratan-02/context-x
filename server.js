import http from 'node:http'
import { readFile } from 'node:fs/promises'
import handler from './api/context-war.js'
const files = {
  '/': ['index.html', 'text/html'],
  '/app.js': ['app.js', 'text/javascript'],
  '/style.css': ['style.css', 'text/css'],
  '/sample.json': ['sample.json', 'application/json'],
}
http
  .createServer(async (req, res) => {
    const path = req.url.split('?')[0]
    if (path === '/api/context-war') return handler(req, res)
    if (!Object.hasOwn(files, path)) {
      res.writeHead(404).end()
      return
    }
    const [name, mime] = files[path]
    res.writeHead(200, { 'content-type': mime + '; charset=utf-8' })
    res.end(await readFile(new URL('./public/' + name, import.meta.url)))
  })
  .listen(3000, '127.0.0.1', () => console.log('http://127.0.0.1:3000'))
