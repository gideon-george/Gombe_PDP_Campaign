import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

const db = new PGlite()
try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      'select nullif(current_setting(''request.jwt.claim.sub'', true), '''')::uuid';
    grant usage on schema auth to authenticated, service_role;
    insert into auth.users values ('11111111-1111-4111-8111-111111111111');
  `)
  const folder = new URL('../supabase/migrations/', import.meta.url)
  for (const file of (await readdir(folder)).filter(file => file.endsWith('.sql')).sort()) {
    await db.exec(await readFile(new URL(file, folder), 'utf8'))
  }
  const user = '11111111-1111-4111-8111-111111111111'
  const fixture = '22222222-2222-4222-8222-222222222222'
  const asRole = role => db.exec('set role ' + role)
  const query = async (sql, params) => (await db.query(sql, params)).rows

  const [{ dates, locations }] = await query('select array_agg(event_date::text order by event_date) dates, count(distinct location)::int locations from gombe_events')
  assert.deepEqual(dates, ['07', '11', '12', '14', '15', '16'].map(day => '2026-12-' + day))
  assert.equal(locations, 5)

  await asRole('anon')
  await assert.rejects(query('select * from gombe_checkins'), /permission denied/)
  await assert.rejects(query('select gombe_check_in(null,null,null)'), /permission denied/)

  await asRole('authenticated')
  await query("select set_config('request.jwt.claim.sub', $1, false)", [user])
  assert.deepEqual(await query('select * from gombe_events'), [])
  await assert.rejects(query("insert into gombe_events(name,location,event_date) values ('Bad','Bad',current_date)"), /row-level security/)
  await asRole('none')
  await query('insert into gombe_admins values ($1)', [user])

  await asRole('authenticated')
  await query(`insert into gombe_events(id,name,location,event_date)
    values ($1,'Live test','Test location',(now() at time zone 'Africa/Lagos')::date)`, [fixture])
  await query("update gombe_events set queue = 'short' where id = $1", [fixture])
  assert.deepEqual((await query('select operation from gombe_audit order by id')).map(row => row.operation), ['INSERT', 'UPDATE'])
  await assert.rejects(query("insert into gombe_audit(operation,event_id,after_event) values ('FAKE',$1,'{}')", [fixture]), /permission denied/)

  await asRole('service_role')
  const checkIn = async (event, visitor = 'a'.repeat(64)) => (await query(
    'select gombe_check_in($1,$2,$3) result', [event, visitor, 'b'.repeat(64)]
  ))[0].result
  assert.equal(await checkIn('33333333-3333-4333-8333-333333333333', 'c'.repeat(64)), 'closed')
  assert.equal(await checkIn(fixture), 'recorded')
  for (let n = 0; n < 7; n++) assert.equal(await checkIn(fixture), 'duplicate')
  assert.equal(await checkIn(fixture), 'limited')
  assert.equal((await query('select count(*)::int count from gombe_checkins'))[0].count, 1)

  await asRole('authenticated')
  const [{ result }] = await query("select gombe_report(null,null,'Test location') result")
  assert.equal(result.events[0].queue, 'short')
  assert.equal(result.activity[0].recorded, 1)
  assert.equal(result.activity[0].duplicates, 7)
  assert.equal((await query("select gombe_report('2099-01-01',null,null) result"))[0].result.events.length, 0)
  await assert.rejects(query('select * from gombe_checkins'), /permission denied/)
  console.log('Passed migration, six-event seed, RLS, audit, check-in persistence, duplicate and rate limiting, and aggregate report checks.')
} finally {
  await db.close()
}
