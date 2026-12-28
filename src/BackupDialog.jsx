import React, { useEffect, useRef, useState } from 'react';
import { serializeBackup, parseBackup, MAX_BACKUP_BYTES } from './backup.js';

export function BackupDialog({ tasks, locked, storageError, onRestore, onClose }) {
  const [candidate, setCandidate] = useState(null);
  const [error, setError] = useState('');
  const [reading, setReading] = useState(false);
  const dialog = useRef(null);
  const closeButton = useRef(null);

  // A file read or stale-storage error can disable the focused control.
  useEffect(() => {
    if (!dialog.current?.contains(document.activeElement) || document.activeElement?.disabled) {
      closeButton.current?.focus();
    }
  }, [reading, locked, candidate]);

  function keepFocus(event) {
    if (event.key !== 'Tab') return;
    const controls = [...event.currentTarget.querySelectorAll('button:not(:disabled), input:not(:disabled)')];
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  }

  function download() {
    setError('');
    try {
      const blob = new Blob([serializeBackup(tasks)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'taskflow-backup.json';
      document.body.appendChild(link);
      link.click();
      link.remove();
      // Allow the browser to start handling the local download.
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (cause) {
      setError(cause.message || 'Could not export tasks.');
    }
  }

  async function chooseFile(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    setCandidate(null);
    setError('');
    if (!file) return;
    setReading(true);
    try {
      if (file.size > MAX_BACKUP_BYTES) throw new Error('Backup exceeds the 4 MiB limit.');
      setCandidate(parseBackup(await file.arrayBuffer()));
    } catch (cause) {
      setError(cause.message || 'Could not read backup file.');
    } finally {
      setReading(false);
    }
  }

  return <div className="modal-bg" onMouseDown={onClose}>
    <section ref={dialog} role="dialog" aria-modal="true" aria-label="Backup & restore" className="modal backup-dialog" onKeyDown={keepFocus} onMouseDown={event => event.stopPropagation()}>
      <div className="modal-head">
        <div><h2>Backup &amp; restore</h2><p>Keep a local copy of your tasks. No upload or account needed.</p></div>
        <button ref={closeButton} type="button" aria-label="Close backup dialog" onClick={onClose}>×</button>
      </div>
      <p className="backup-note">A backup includes all tasks and private notes, not just the current filter. Store it somewhere safe.</p>
      <button className="add" type="button" disabled={locked} onClick={download}>Download backup</button>
      <hr/>
      <label>Choose backup file<input type="file" accept=".json,application/json" disabled={locked || reading} onChange={chooseFile}/></label>
      <p className="backup-note">Restoring replaces the whole task list, including completed tasks and recurrence links. Download the current workspace first. Only TaskFlow version 1 backups up to 4 MiB are accepted.</p>
      {candidate !== null && <p className="backup-preview" role="status">Replace {tasks.length} current task(s) with {candidate.length} backup task(s).</p>}
      {reading && <p role="status">Reading backup…</p>}
      {error && <p className="storage-warning" role="alert">{error}</p>}
      {storageError && <p className="storage-warning" role="alert">{storageError}</p>}
      <div className="actions">
        <button type="button" className="cancel" onClick={onClose}>Cancel</button>
        <button type="button" className="delete-confirm" disabled={locked || reading || candidate === null}
          onClick={() => { if (onRestore(candidate)) onClose(); }}>Replace tasks</button>
      </div>
    </section>
  </div>;
}
