<!--
  Default tasks for a room or the whole home (lib/default-tasks.ts): those
  it doesn't have yet, ticked to be added. Untick any that don't apply.
  Takes over the page, like the task form.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { missingDefaults } from '../lib/default-tasks';
  import { addDefaultTasks, app, roomName, ui } from '../lib/state.svelte';
  import { frequencyLabel } from '../lib/tasks';
  import { plural } from '../lib/text';

  const { room }: { room: string } = $props();

  /* read once, so the list doesn't shrink while the tasks are being saved */
  const suggestions = untrack(() => missingDefaults(app.plan, room, app.tasks));
  let ticked = $state(suggestions.filter((task) => !task.optional).map((task) => task.name));
  let saving = $state(false);

  function close(): void {
    ui.overlay = null;
  }

  function toggle(name: string): void {
    ticked = ticked.includes(name) ? ticked.filter((other) => other !== name) : [...ticked, name];
  }

  async function add(): Promise<void> {
    saving = true;
    await addDefaultTasks(
      room,
      suggestions.filter((task) => ticked.includes(task.name)),
    );
    close();
  }
</script>

<svelte:window
  onkeydown={(event) => {
    if (event.key === 'Escape') {
      close();
    }
  }}
/>

<div class="scrim">
  <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="defaults-title">
    <h2 id="defaults-title">Default tasks · {roomName(room)}</h2>
    {#if suggestions.length}
      <p class="hint">Untick what you don't need. You can change any task later.</p>
      <div class="default-list">
        {#each suggestions as task (task.name)}
          <label class="piece-pick">
            <input
              type="checkbox"
              data-default={task.name}
              checked={ticked.includes(task.name)}
              onchange={() => toggle(task.name)}
            />
            <span>
              {task.name}
              <span class="hint num">{frequencyLabel(task)} · {plural(task.pts, 'step')}</span>
            </span>
          </label>
        {/each}
      </div>
    {:else}
      <div class="empty">All the default tasks are already here.</div>
    {/if}
    <div class="actions">
      {#if suggestions.length}
        <button
          class="btn primary grow"
          id="defaults-add"
          disabled={saving || !ticked.length}
          onclick={add}>Add {plural(ticked.length, 'task')}</button
        >
      {/if}
      <button class="btn" id="defaults-cancel" onclick={close}>Close</button>
    </div>
  </div>
</div>
