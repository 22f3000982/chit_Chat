import { useState } from 'react'
import { supabase } from './supabase'
import { diagnosePush, logout, needsHomeScreen } from './push'
import { initials, compressImage } from './utils'
import { Back } from './icons'
import { setLocal, sha256, useLocal, WALL_COLORS, wallpaperStyle } from './local'
import StorageSheet from './Storage'
import Avatar, { removeAvatar, uploadAvatar } from './Avatar'

export default function Settings({ me, friends = [], isAdmin, antiDelete, onClose, onChange, flash, hasLock, onChangeLockCode, push, onPushOn, onPushOff }) {
  const [pass, setPass] = useState('')
  const [saving, setSaving] = useState(false)
  const [theme, setTheme] = useLocal('theme', 'light')
  const [appLock] = useLocal('appLock', null)
  const [lockDelay, setLockDelay] = useLocal('appLockDelay', 0)
  const [speechLang, setSpeechLang] = useLocal('speechLang', 'hi-IN')
  const [wallOpen, setWallOpen] = useState(false)
  const [pinDialog, setPinDialog] = useState(false)
  const [storageOpen, setStorageOpen] = useState(false)
  const [photoBusy, setPhotoBusy] = useState(false)
  const [check, setCheck] = useState(null) // null | 'running' | steps[]
  const [clearOpen, setClearOpen] = useState(false)
  const [snsBusy, setSnsBusy] = useState(false)

  async function toggleAntiDelete() {
    setSnsBusy(true)
    const { error } = await supabase.rpc('set_anti_delete', { on_: !antiDelete })
    setSnsBusy(false)
    if (error) return flash(error.message || 'Could not change it')
    flash(!antiDelete ? 'sns.pop is ON — deleted messages now stay, for both of you' : 'sns.pop is OFF — deletes work like normal again')
  }

  async function runCheck() {
    setCheck('running')
    try {
      const steps = await diagnosePush(me.id)
      setCheck(steps)
      if (steps.every((x) => x.ok)) onPushOn?.(true)
    } catch (e) {
      setCheck([{ label: 'Check', ok: false, detail: e.message, fix: 'Try again.' }])
    }
  }

  async function changePhoto(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setPhotoBusy(true)
    try {
      onChange(await uploadAvatar(me, file), true)
      flash('Profile photo updated ✔')
    } catch (err) {
      flash(err.message || 'Could not upload photo')
    }
    setPhotoBusy(false)
  }

  async function deletePhoto() {
    try {
      onChange(await removeAvatar(me), true)
      flash('Profile photo removed')
    } catch (err) {
      flash(err.message)
    }
  }

  async function changePassword() {
    if (pass.length < 6) return flash('Password must be at least 6 characters')
    setSaving(true)
    const { error } = await supabase.auth.updateUser({ password: pass })
    setSaving(false)
    if (error) return flash(error.message)
    setPass('')
    flash('Password changed ✔')
  }

  return (
    <aside className="settings">
      <header className="chat-header">
        <button className="icon-btn" onClick={onClose} aria-label="Back"><Back /></button>
        <div className="who-name">Settings</div>
      </header>
      <div className="settings-me">
        <label className="avatar-edit" title="Change profile photo">
          <Avatar person={me} className="big" />
          <span className="cam">{photoBusy ? '…' : '📷'}</span>
          <input type="file" accept="image/*" hidden onChange={changePhoto} disabled={photoBusy} />
        </label>
        <div>
          <b>{me.name}</b>
          <small>Tap the photo to change it</small>
          {me.avatar_path && <button className="link small-link" onClick={deletePhoto}>Remove photo</button>}
        </div>
      </div>

      <h3>Notifications</h3>
      <label className="setting">
        <div>
          <b>Message notifications</b>
          <small>
            {push === 'unsupported'
              ? 'This browser does not support notifications.'
              : needsHomeScreen()
                ? 'On iPhone: Share → Add to Home Screen, then open the app from there to turn this on.'
                : push === 'blocked'
                  ? 'Blocked. Allow notifications for this site in your browser settings.'
                  : 'Get a notification on this device when a message arrives.'}
          </small>
        </div>
        <input
          type="checkbox"
          className="switch"
          checked={push === 'on'}
          disabled={push === 'unsupported' || push === 'blocked' || needsHomeScreen()}
          onChange={(e) => (e.target.checked ? onPushOn() : onPushOff())}
        />
      </label>

      <div className="setting check-row">
        <button className="primary small" onClick={runCheck} disabled={check === 'running'}>
          {check === 'running' ? 'Checking…' : '🔍 Check notifications'}
        </button>
        <small>Checks every step and sends you a test notification.</small>
      </div>
      {Array.isArray(check) && (
        <div className="check-list">
          {check.map((st) => (
            <div key={st.label} className={'check-item' + (st.ok ? ' ok' : ' bad')}>
              <span className="check-ico">{st.ok ? '✅' : '❌'}</span>
              <div>
                <b>{st.label}</b>
                <small>{st.detail}</small>
                {!st.ok && st.fix && <small className="check-fix">👉 {st.fix}</small>}
              </div>
            </div>
          ))}
          {check.every((x) => x.ok) && (
            <p className="check-note">
              All good. If the test popup still didn't show on your phone: turn off Battery saver / Data saver for Chrome,
              check Do Not Disturb, and in phone Settings → Apps → Chrome → Notifications make sure they're on.
            </p>
          )}
        </div>
      )}

      <h3>Appearance</h3>
      <div className="setting">
        <div><b>Theme</b></div>
        <div className="seg">
          {[['light', '☀️ Light'], ['dark', '🌙 Dark'], ['system', 'Auto']].map(([v, l]) => (
            <button key={v} className={theme === v ? 'on' : ''} onClick={() => setTheme(v)}>{l}</button>
          ))}
        </div>
      </div>
      <button className="setting as-btn" onClick={() => setWallOpen(true)}>
        <div><b>Chat wallpaper</b><small>Colour or your own photo (this device)</small></div>
        <span className="chev">›</span>
      </button>

      <h3>Privacy</h3>
      <label className="setting">
        <div>
          <b>Hide last seen</b>
          <small>If you hide yours, you won't see theirs either.</small>
        </div>
        <input type="checkbox" className="switch" checked={me.hide_last_seen} onChange={(e) => onChange({ hide_last_seen: e.target.checked })} />
      </label>
      <label className="setting">
        <div>
          <b>Read receipts (blue ticks)</b>
          <small>If turned off, you won't send or see blue ticks.</small>
        </div>
        <input type="checkbox" className="switch" checked={me.read_receipts} onChange={(e) => onChange({ read_receipts: e.target.checked })} />
      </label>

      <h3>App lock</h3>
      <label className="setting">
        <div>
          <b>Lock app with PIN</b>
          <small>Asks for a PIN every time you open the app (this device).</small>
        </div>
        <input
          type="checkbox"
          className="switch"
          checked={!!appLock}
          onChange={(e) => (e.target.checked ? setPinDialog(true) : (setLocal('appLock', null), flash('App lock turned off')))}
        />
      </label>
      {appLock && (
        <div className="setting">
          <div><b>Lock after</b></div>
          <div className="seg">
            {[[0, 'Immediately'], [60, '1 min'], [300, '5 min']].map(([v, l]) => (
              <button key={v} className={lockDelay === v ? 'on' : ''} onClick={() => setLockDelay(v)}>{l}</button>
            ))}
          </div>
        </div>
      )}

      <h3>Chat lock</h3>
      <button className="setting as-btn" onClick={onChangeLockCode}>
        <div>
          <b>{hasLock ? 'Change secret code' : 'Set secret code'}</b>
          <small>Used to open locked chats. Type it in the search bar to see hidden chats.</small>
        </div>
        <span className="chev">›</span>
      </button>

      <h3>Voice typing</h3>
      <div className="setting">
        <div><b>Language</b><small>For the 🗣️ speak-to-type button</small></div>
        <div className="seg">
          {[['hi-IN', 'हिन्दी'], ['en-IN', 'English']].map(([v, l]) => (
            <button key={v} className={speechLang === v ? 'on' : ''} onClick={() => setSpeechLang(v)}>{l}</button>
          ))}
        </div>
      </div>

      <h3>Storage</h3>
      <button className="setting as-btn" onClick={() => setStorageOpen(true)}>
        <div><b>📊 Storage used</b><small>See how much of the free 1 GB is used, and delete big files</small></div>
        <span className="chev">›</span>
      </button>

      <h3>Security</h3>
      <div className="setting">
        <input className="pin-field" type="password" autoCapitalize="none" placeholder="New password (min 6)" value={pass} onChange={(e) => setPass(e.target.value)} />
        <button className="primary small" onClick={changePassword} disabled={saving}>Change password</button>
      </div>

      {isAdmin && (
        <>
          <h3>Admin</h3>
          <div className="setting">
            <div><b>sns.pop</b><small>When on, "delete for everyone" stops wiping messages — they stay, marked "deleted by …", visible the same way to both of you</small></div>
            <input type="checkbox" className="switch" checked={antiDelete} disabled={snsBusy} onChange={toggleAntiDelete} aria-label="Toggle sns.pop" />
          </div>
          <button className="setting as-btn" onClick={() => setClearOpen(true)}>
            <div><b>🧹 Clear all chats</b><small>Archives the message counts, then deletes every message and media file for both of you</small></div>
            <span className="chev">›</span>
          </button>
        </>
      )}

      <button className="logout" onClick={logout}>Log out</button>

      {wallOpen && <WallpaperPicker onClose={() => setWallOpen(false)} flash={flash} />}
      {pinDialog && <AppPinDialog onClose={() => setPinDialog(false)} flash={flash} />}
      {storageOpen && <StorageSheet me={me} friends={friends} onClose={() => setStorageOpen(false)} flash={flash} />}
      {clearOpen && <ClearChatsDialog me={me} friends={friends} onClose={() => setClearOpen(false)} flash={flash} />}
    </aside>
  )
}

function ClearChatsDialog({ me, friends, onClose, flash }) {
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)

  async function run() {
    setBusy(true)
    try {
      // 1) archive counts + wipe every message row (server checks admin status itself)
      const { error } = await supabase.rpc('admin_clear_chats')
      if (error) throw error

      // 2) clear the media files too, keeping profile photos
      for (const person of [me, ...friends]) {
        for (let offset = 0; offset < 20000; offset += 1000) {
          const { data, error: listErr } = await supabase.storage
            .from('media')
            .list(person.id, { limit: 1000, offset, sortBy: { column: 'created_at', order: 'desc' } })
          if (listErr) break
          const names = (data || []).filter((f) => f.id && !f.name.startsWith('avatar-')).map((f) => `${person.id}/${f.name}`)
          if (names.length) await supabase.storage.from('media').remove(names)
          if (!data || data.length < 1000) break
        }
      }
      flash('All chats cleared. Counts were kept.')
      onClose()
    } catch (e) {
      flash(e.message || 'Could not clear chats')
      setBusy(false)
    }
  }

  return (
    <div className="overlay" onClick={!busy ? onClose : undefined}>
      <div className="dialog code-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="lock-big">🧹</div>
        <p>Clear all chats?</p>
        <small>
          This deletes every message and media file for both of you — it cannot be undone.
          Message counts on profiles are kept. Type <b>DELETE</b> to confirm.
        </small>
        <input
          autoFocus
          placeholder="Type DELETE"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          disabled={busy}
        />
        <div className="dialog-actions row">
          <button type="button" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="button" className="danger-text" disabled={typed !== 'DELETE' || busy} onClick={run}>
            {busy ? 'Clearing…' : 'Clear all chats'}
          </button>
        </div>
      </div>
    </div>
  )
}

export function WallpaperPicker({ onClose, flash }) {
  const [wall, setWall] = useLocal('wallpaper', { type: 'default' })
  const [busy, setBusy] = useState(false)

  async function pickPhoto(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBusy(true)
    const small = await compressImage(file, 1280, 0.75)
    const url = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(small) })
    setBusy(false)
    if (url.length > 3_500_000) return flash('Photo is too big, try another one')
    setWall({ type: 'image', value: url })
    flash('Wallpaper set ✔')
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet wall-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-title">Chat wallpaper</div>
        <div className="wall-grid">
          <button className={'wall-opt default' + (wall.type === 'default' ? ' on' : '')} onClick={() => setWall({ type: 'default' })}>Default</button>
          {WALL_COLORS.map((c) => (
            <button key={c} className={'wall-opt' + (wall.type === 'color' && wall.value === c ? ' on' : '')} style={{ background: c }} onClick={() => setWall({ type: 'color', value: c })} aria-label={'Colour ' + c} />
          ))}
          <label className={'wall-opt photo' + (wall.type === 'image' ? ' on' : '')} style={wall.type === 'image' ? wallpaperStyle(wall) : undefined}>
            <input type="file" accept="image/*" hidden onChange={pickPhoto} />
            {busy ? '…' : wall.type === 'image' ? '' : '🖼️ Photo'}
          </label>
        </div>
        <button onClick={onClose}>Done</button>
      </div>
    </div>
  )
}

function AppPinDialog({ onClose, flash }) {
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  const [err, setErr] = useState('')
  async function save(e) {
    e.preventDefault()
    if (!/^\d{4,6}$/.test(a)) return setErr('PIN must be 4 to 6 digits')
    if (a !== b) return setErr("PINs don't match")
    setLocal('appLock', await sha256('app:' + a))
    flash('App lock is on 🔒')
    onClose()
  }
  const clean = (v) => v.replace(/\D/g, '').slice(0, 6)
  return (
    <div className="overlay" onClick={onClose}>
      <form className="dialog code-dialog" onClick={(e) => e.stopPropagation()} onSubmit={save}>
        <div className="lock-big">📱</div>
        <p>Set app lock PIN</p>
        <small>4–6 digits. If you forget it, you can log out and log in again.</small>
        <input type="password" inputMode="numeric" autoFocus placeholder="PIN" value={a} onChange={(e) => { setA(clean(e.target.value)); setErr('') }} />
        <input type="password" inputMode="numeric" placeholder="Type it again" value={b} onChange={(e) => { setB(clean(e.target.value)); setErr('') }} />
        {err && <div className="error">{err}</div>}
        <div className="dialog-actions row">
          <button type="button" onClick={onClose}>Cancel</button>
          <button type="submit">Save</button>
        </div>
      </form>
    </div>
  )
}
