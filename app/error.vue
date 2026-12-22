<script setup lang="ts">
import type { NuxtError } from "#app";
import AppHeader from "~/components/AppHeader.vue";

const props = defineProps<{ error: NuxtError }>();
const notFound = props.error.statusCode === 404;
useHead({ title: notFound ? "Not found" : "Something went wrong" });
</script>

<template>
  <div>
    <AppHeader />
    <main class="main container">
      <div class="reader-header">
        <h1>{{ notFound ? "This page doesn't exist" : "Something went wrong" }}</h1>
        <p class="muted">{{ notFound ? "Check the address, or go back to the surah list." : "The Quran service may not be responding. Try again in a moment." }}</p>
        <p><button type="button" class="btn btn-primary" @click="clearError({ redirect: '/' })">Go to the surah list</button></p>
      </div>
    </main>
  </div>
</template>
