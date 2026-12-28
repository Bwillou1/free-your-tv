import './remote.css';
import { startRemoteApp } from './RemoteApp';

const root = document.getElementById('app');
if (!root) throw new Error('Missing remote app root');
startRemoteApp(root);
