<!--
  A card dealt while drafting the day: an architect's drawing of the task's
  room with its furniture and, in gold, what the task is about; its number,
  its steps and its kind of work in the corners; a stamp across the plan
  when it is late. Below: the room, the task and how often it repeats.
  Tapping it takes it onto the day's list. A card bigger than the steps
  left shows as too big and can't be taken.
-->
<script lang="ts">
  import { kindIcon } from '../lib/kinds';
  import { cardTile } from '../lib/plan/card';
  import { guessTarget, isTarget } from '../lib/plan/furniture';
  import {
    app,
    categoryName,
    roomName,
    roomPieces,
    taskNumber,
    visibleTasks,
  } from '../lib/state.svelte';
  import {
    daysLate,
    frequencyLabel,
    groupStatus,
    pointsOf,
    statusFor,
    type Task,
  } from '../lib/tasks';

  const { task, fits, onTake }: { task: Task; fits: boolean; onTake: () => void } = $props();

  const status = $derived(statusFor(task, app.now));
  const target = $derived(
    isTarget(task.target) ? task.target : guessTarget(task.name, roomPieces(task.room)),
  );
  const roomStatus = $derived(
    groupStatus(
      visibleTasks().filter((other) => other.room === task.room),
      app.now,
    ).status,
  );
  const tile = $derived(
    cardTile({
      plan: app.plan,
      roomId: task.room,
      status: roomStatus,
      target,
      patternId: 'hatch-' + task.id.replace(/[^\w-]/g, ''),
    }),
  );
  const stamp = $derived.by(() => {
    if (status !== 'late') {
      return null;
    }
    const days = daysLate(task, app.now);
    return `${days} ${days === 1 ? 'DAY' : 'DAYS'} LATE`;
  });
  const steps = $derived(pointsOf(task));
</script>

<button
  class="card s-{status}"
  class:too-big={!fits}
  disabled={!fits}
  data-card={task.id}
  aria-label="Take {task.name}, {roomName(task.room)}, {steps} steps{fits ? '' : ' (too big)'}"
  onclick={onTake}
>
  <span class="card-tile">
    <svg viewBox={tile.viewBox} aria-hidden="true">{@html tile.svg}</svg>
    <span class="card-no">No.{taskNumber(task.id)}</span>
    <span class="card-steps">{steps}</span>
    <span class="card-kind" title={categoryName(task.cat)}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={kindIcon(task.cat)} /></svg>
    </span>
    {#if stamp}<span class="card-stamp">{stamp}</span>{/if}
    {#if !fits}<span class="card-too-big">Too big</span>{/if}
  </span>
  <span class="card-band">
    <span class="card-room">{roomName(task.room).toUpperCase()}</span>
    <span class="card-name">{task.name}</span>
    <span class="card-every">{frequencyLabel(task)}</span>
  </span>
</button>
