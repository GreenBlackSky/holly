<!--
  "Steps the house needs", on The ledger: how many steps a day the list asks
  for, and where they come from, by room or by kind of work. Tap a bar to
  see its heaviest tasks.
-->
<script lang="ts">
  import { loadGroups, loadOf, loadText, minutesText, suggestedSteps, taskLoad } from '../lib/load';
  import { app, categoryName, roomName } from '../lib/state.svelte';
  import { frequencyLabel } from '../lib/tasks';

  const TASKS_SHOWN = 5;
  const SPLITS = [
    { by: 'room', label: 'By room' },
    { by: 'cat', label: 'By kind' },
  ] as const;

  let by = $state<'room' | 'cat'>('room');
  let open = $state<string | null>(null);

  const load = $derived(loadOf(app.tasks));
  const groups = $derived(loadGroups(app.tasks, by));
  const nameOf = (id: string): string => (by === 'room' ? roomName(id) : categoryName(id));

  function split(next: 'room' | 'cat'): void {
    by = next;
    open = null;
  }
</script>

<div class="section-title" data-needed-title>
  <h2>Steps the house needs</h2>
</div>
<div class="needs" data-needed>
  {#if load > 0}
    <div>
      <span class="kv num">{loadText(load)}</span> <span class="hint">a day on average</span>
    </div>
    <div class="hint num">
      about {minutesText(load)} · {suggestedSteps(app.tasks)} planned, with a little spare
    </div>
    <div class="filters">
      {#each SPLITS as option (option.by)}
        <button
          class="chip sm"
          class:sel={by === option.by}
          aria-pressed={by === option.by}
          data-by={option.by}
          onclick={() => split(option.by)}>{option.label}</button
        >
      {/each}
    </div>
    {#each groups as group (group.id)}
      <button
        class="hbar"
        data-group={group.id}
        aria-expanded={open === group.id}
        onclick={() => (open = open === group.id ? null : group.id)}
      >
        <span>{nameOf(group.id)}</span>
        <span class="tr"><span style="width:{(group.load / groups[0].load) * 100}%"></span></span>
        <span class="v num">{loadText(group.load)}</span>
      </button>
      {#if open === group.id}
        {#each group.tasks.slice(0, TASKS_SHOWN) as task (task.id)}
          <div class="nl">
            <span>{task.name} <span style="color:var(--ink-3)">· {frequencyLabel(task)}</span></span
            >
            <span class="r num">{loadText(taskLoad(task))}</span>
          </div>
        {/each}
        {#if group.tasks.length > TASKS_SHOWN}
          <div class="nl"><span>and {group.tasks.length - TASKS_SHOWN} lighter</span></div>
        {/if}
      {/if}
    {/each}
  {:else}
    <div class="empty" style="padding:8px">Add tasks to see how many steps a day they take.</div>
  {/if}
</div>
