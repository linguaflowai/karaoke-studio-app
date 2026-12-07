import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../App';
import { QueueItem } from './PlaybackQueue';

type Nav = NativeStackNavigationProp<RootStackParamList>;

/** Oeffnet den passenden Player fuer einen Eintrag der Wiedergabeliste. */
export const openQueueItem = (navigation: object, item: QueueItem, replace: boolean): void => {
  const nav = navigation as unknown as Nav;
  if (item.type === 'media') {
    const params = { uri: item.uri, title: item.title, fileName: item.fileName, kind: item.kind };
    if (replace) nav.replace('MediaPlayer', params);
    else nav.navigate('MediaPlayer', params);
  } else {
    const params = { projectId: item.projectId, autoPlay: true };
    if (replace) nav.replace('Player', params);
    else nav.navigate('Player', params);
  }
};
