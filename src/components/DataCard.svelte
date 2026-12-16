<!--
  "Your data": where the house is kept (this browser, or the signed-in
  account), and saving and restoring a backup file of it. The backup
  exported from the original claude.ai app imports here too.
-->
<script lang="ts">
  import { APP_ID, OLD_APP_ID, database, type Backup } from '../lib/db';
  import { countDocs, downloadBackup, readBackupFile } from '../lib/db/backup';
  import { storage } from '../lib/state.svelte';
  import { dialog } from '../lib/ui/dialog.svelte';
  import { toast } from '../lib/ui/toast.svelte';

  let fileInput: HTMLInputElement;

  const where = $derived(storage.where === 'account' ? 'in your account' : 'on this device');

  /** A backup of this app, or of Home Rounds (the app's old name). */
  async function readEitherBackup(file: File): Promise<Backup> {
    try {
      return await readBackupFile(file, APP_ID);
    } catch (e) {
      try {
        return await readBackupFile(file, OLD_APP_ID);
      } catch {
        throw e;
      }
    }
  }

  async function save(): Promise<void> {
    try {
      await downloadBackup(await database(), APP_ID);
    } catch (e) {
      console.error(e);
      toast('Couldn’t save the backup. Try again.');
    }
  }

  async function restore(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    let backup: Backup;
    try {
      backup = await readEitherBackup(file);
    } catch (e) {
      toast((e as Error).message);
      return;
    }
    const when = new Date(backup.exportedAt).toLocaleString();
    const result = await dialog({
      title: 'Replace everything?',
      text: `Everything ${where} will be replaced by the backup from ${when} (${countDocs(backup)} items).`,
      actions: [
        { label: 'Cancel', value: false },
        { label: 'Replace', value: true, kind: 'danger' },
      ],
    });
    if (!result.value) {
      return;
    }
    try {
      await (await database()).importAll(backup);
      toast('Backup restored');
    } catch (e) {
      console.error(e);
      toast('Couldn’t restore the backup. Try again.');
    }
  }
</script>

<div class="section-title">
  <h2>Your data</h2>
  <span class="sub">{storage.where === 'account' ? 'Your account' : 'This device'}</span>
</div>
<div class="card" data-storage={storage.where}>
  <p class="hint" style="margin:0 0 12px">
    {#if storage.where === 'account'}
      The house is kept in your Google account and syncs between your devices; it works offline too.
      A backup saves a copy of what’s in the account.
    {:else if storage.where === 'waiting'}
      Opening your account…
    {:else}
      Everything is saved in this browser only. Save a backup now and then — and before clearing
      browser data.
    {/if}
  </p>
  <div class="actions">
    <button class="btn" data-export disabled={storage.where === 'waiting'} onclick={save}
      >Save backup</button
    >
    <button
      class="btn"
      data-import
      disabled={storage.where === 'waiting'}
      onclick={() => fileInput.click()}>Restore backup…</button
    >
    <input
      bind:this={fileInput}
      type="file"
      accept="application/json,.json"
      hidden
      onchange={restore}
    />
  </div>
</div>
