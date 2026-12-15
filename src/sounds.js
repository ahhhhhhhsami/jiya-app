// Notification sounds you can pick in Settings (Android). Channel ids are "<group>_<id>" because Android
// fixes a channel's sound when it is created, so each sound gets its own channel and the Worker picks it.
export const GROUPS = {
  hearts: {
    title: 'Messages, hearts and letters',
    sounds: [
      { id: 'default', name: 'Phone default' },
      { id: 'chime', name: 'Chime', file: 'n_chime.wav', src: require('../assets/sounds/n_chime.wav') },
      { id: 'bell', name: 'Bell', file: 'n_bell.wav', src: require('../assets/sounds/n_bell.wav') },
      { id: 'pop', name: 'Pop', file: 'n_pop.wav', src: require('../assets/sounds/n_pop.wav') },
      { id: 'harp', name: 'Harp', file: 'n_harp.wav', src: require('../assets/sounds/n_harp.wav') },
      { id: 'marimba', name: 'Marimba', file: 'n_marimba.wav', src: require('../assets/sounds/n_marimba.wav') },
      { id: 'heartbeat', name: 'Heartbeat', file: 'n_heartbeat.wav', src: require('../assets/sounds/n_heartbeat.wav') },
      { id: 'whistle', name: 'Whistle', file: 'n_whistle.wav', src: require('../assets/sounds/n_whistle.wav') },
      { id: 'drop', name: 'Water drop', file: 'n_drop.wav', src: require('../assets/sounds/n_drop.wav') },
    ],
  },
  calls: {
    title: 'Incoming calls',
    sounds: [
      { id: 'default', name: 'Phone default' },
      { id: 'soft', name: 'Soft ring', file: 'r_soft.wav', src: require('../assets/sounds/r_soft.wav') },
      { id: 'classic', name: 'Classic ring', file: 'r_classic.wav', src: require('../assets/sounds/r_classic.wav') },
      { id: 'love', name: 'Love tune', file: 'r_love.wav', src: require('../assets/sounds/r_love.wav') },
    ],
  },
};
