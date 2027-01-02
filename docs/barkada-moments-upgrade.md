# Barkada Moments release scope

The public homepage does not include the Barkada Moments wall, photo gallery,
photo editor, AI artwork UI, or related navigation. The admin photo manager and
existing Moments backend/data remain available.

The homepage release preserves karaoke playback and search, ads, themes, QR
controls, fullscreen behavior, and the stage ticker. Regression tests cover the
public UI boundary and the retained backend contracts.

Before deploying, verify host and guest playback, search, QR joining, fullscreen,
and ad placement on supported mobile and desktop browsers. Do not treat passing
automated tests as verification of a live production deployment.
