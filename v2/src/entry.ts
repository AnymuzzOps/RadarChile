// Keep all public sections in a single client root. Technical/legacy routes remain explicit.
import {publicSection} from './fusion/routes';
if(publicSection(location.pathname)){void import('./fusion/main');}
else{void import('./client/main');}
