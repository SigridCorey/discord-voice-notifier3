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
    const message = `${username} se ha unido a la llamada`;
    const audioPath = path.join('/tmp', `${Date.now()}.wav`);

    try {
      // Generate WAV file with espeak in Spanish
      await generateTTS(message, audioPath);

      // Join the voice channel
      const connection = joinVoiceChannel({
        channelId: newState.channel.id,
        guildId: newState.guild.id,
        adapterCreator: newState.guild.voiceAdapterCreator,
        selfDeaf: false,
      });

      // Wait until the connection is ready before playing
      await entersState(connection, VoiceConnectionStatus.Ready, 10_000);

      const player = createAudioPlayer();
      const resource = createAudioResource(audioPath);

      player.play(resource);
      connection.subscribe(player);

      // Disconnect and clean up once the audio finishes
      player.on(AudioPlayerStatus.Idle, () => {
        connection.destroy();
        fs.unlink(audioPath, () => {});
      });

      player.on('error', (err) => {
        console.error('Audio player error:', err);
        connection.destroy();
        fs.unlink(audioPath, () => {});
      });

      // Guard against the connection dropping unexpectedly
      connection.on(VoiceConnectionStatus.Disconnected, () => {
        connection.destroy();
        fs.unlink(audioPath, () => {});
      });
    } catch (error) {
      console.error('Error playing notification:', error);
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
