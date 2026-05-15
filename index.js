const { Client, GatewayIntentBits } = require('discord.js');
const {
  joinVoiceChannel,
  createAudioPlayer,
  createAudioResource,
  AudioPlayerStatus,
  VoiceConnectionStatus,
  entersState,
} = require('@discordjs/voice');
const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');

// How long (ms) to wait for the voice connection to become ready.
const CONNECTION_TIMEOUT_MS = 10_000;
// Hard upper bound (ms) for the entire join-speak-disconnect flow.
const FLOW_TIMEOUT_MS = 30_000;

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates]
});

client.on('ready', () => {
  console.log(`Bot logged in as ${client.user.tag}`);
});

client.on('voiceStateUpdate', async (oldState, newState) => {
  // Only react when a non-bot user joins a voice channel
  if (!oldState.channel && newState.channel && !newState.member.user.bot) {
    const username = newState.member.user.username;
    const channelName = newState.channel.name;
    const message = `${username} se ha unido a la llamada`;
    const audioPath = path.join('/tmp', `${Date.now()}.wav`);

    console.log(`[voiceStateUpdate] ${username} joined #${channelName} — preparing announcement`);

    // Hard timeout: destroy the connection and clean up if the whole flow
    // takes longer than FLOW_TIMEOUT_MS (e.g. espeak hangs, player stalls).
    let connection;
    const flowTimer = setTimeout(() => {
      console.error(`[timeout] Flow exceeded ${FLOW_TIMEOUT_MS}ms for ${username} — forcing cleanup`);
      if (connection) {
        try { connection.destroy(); } catch (_) {}
      }
      fs.unlink(audioPath, () => {});
    }, FLOW_TIMEOUT_MS);

    try {
      // Generate WAV file with espeak in Spanish
      console.log(`[tts] Generating audio: "${message}" → ${audioPath}`);
      await generateTTS(message, audioPath);
      console.log(`[tts] Audio file written successfully`);

      // Join the voice channel
      console.log(`[voice] Joining channel ${channelName} (${newState.channel.id})`);
      connection = joinVoiceChannel({
        channelId: newState.channel.id,
        guildId: newState.guild.id,
        adapterCreator: newState.guild.voiceAdapterCreator,
        selfDeaf: false,
      });

      // Wait until the connection is ready before playing
      console.log(`[voice] Waiting for connection to become Ready…`);
      await entersState(connection, VoiceConnectionStatus.Ready, CONNECTION_TIMEOUT_MS);
      console.log(`[voice] Connection is Ready`);

      const player = createAudioPlayer();
      const resource = createAudioResource(audioPath);

      // Subscribe before playing so no packets are missed
      connection.subscribe(player);
      player.play(resource);
      console.log(`[player] Playback started`);

      // Disconnect and clean up immediately once the audio finishes
      player.once(AudioPlayerStatus.Idle, () => {
        console.log(`[player] Playback finished — disconnecting`);
        clearTimeout(flowTimer);
        connection.destroy();
        fs.unlink(audioPath, () => {});
      });

      player.on('error', (err) => {
        console.error(`[player] Error during playback:`, err);
        clearTimeout(flowTimer);
        connection.destroy();
        fs.unlink(audioPath, () => {});
      });

      // Guard against the connection dropping before playback ends
      connection.on(VoiceConnectionStatus.Disconnected, () => {
        console.warn(`[voice] Connection dropped unexpectedly — cleaning up`);
        clearTimeout(flowTimer);
        // Only destroy if the connection hasn't already been torn down
        try { connection.destroy(); } catch (_) {}
        fs.unlink(audioPath, () => {});
      });
    } catch (error) {
      console.error(`[error] Failed to announce ${username}:`, error);
      clearTimeout(flowTimer);
      if (connection) {
        try { connection.destroy(); } catch (_) {}
      }
      fs.unlink(audioPath, () => {});
    }
  }
});

/**
 * Use espeak to synthesise `text` in Spanish and write a WAV file to `outputPath`.
 */
function generateTTS(text, outputPath) {
  return new Promise((resolve, reject) => {
    execFile(
      'espeak',
      ['-v', 'es', '-w', outputPath, text],
      (error) => {
        if (error) {
          reject(error);
        } else {
          resolve();
        }
      }
    );
  });
}

client.login(process.env.DISCORD_TOKEN);
