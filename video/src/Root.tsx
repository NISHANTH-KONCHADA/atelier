import { Composition } from 'remotion'
import { Launch } from './Launch'
import { timeline } from './timing'

export const Root = () => <Composition id="Launch" component={Launch} durationInFrames={timeline.durationInFrames} fps={timeline.fps} width={1920} height={1080} />
