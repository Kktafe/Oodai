import 'fake-indexeddb/auto';
// Each test 'reopens' the app in one process; a live channel would make the old copies answer.
Reflect.deleteProperty(globalThis, 'BroadcastChannel');
