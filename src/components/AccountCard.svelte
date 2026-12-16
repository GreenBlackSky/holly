<!--
  "Account", near the end of The ledger: Google sign-in (optional). Signed
  in, the house is kept in the account and syncs between devices.
-->
<script lang="ts">
  import { account, signIn, signOut } from '../lib/account.svelte';
</script>

<div class="section-title">
  <h2>Account</h2>
  {#if account.now.status === 'signed-in'}
    <span class="sub">{account.now.name || 'Google'}</span>
  {/if}
</div>
<div class="card" data-account={account.now.status}>
  <p class="hint" style="margin:0 0 12px">
    {#if account.now.status === 'signed-in'}
      Signed in as <b>{account.now.email || account.now.name}</b>. The house is kept in your account
      and syncs between your devices.
    {:else if account.now.status === 'unavailable'}
      Sign-in isn’t available right now. Check the connection.
    {:else}
      Not signed in. Sign in with Google to keep the house in your account and sync it between
      devices. It’s optional: signed out, everything stays in this browser.
    {/if}
  </p>
  <div class="actions">
    {#if account.now.status === 'signed-in'}
      <button class="btn" data-act="signout" disabled={account.busy} onclick={signOut}
        >Sign out</button
      >
    {:else}
      <button
        class="btn primary"
        data-act="signin"
        disabled={account.busy || account.now.status === 'loading'}
        onclick={signIn}>Sign in with Google</button
      >
    {/if}
  </div>
</div>
