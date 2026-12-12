import importlib.util,json,tempfile,unittest
from pathlib import Path
spec=importlib.util.spec_from_file_location('feed',Path(__file__).with_name('fetch-radar-papers.py'))
feed=importlib.util.module_from_spec(spec);spec.loader.exec_module(feed)
class FeedTests(unittest.TestCase):
 def test_success_then_api_failure_and_empty_preserve_history(self):
  with tempfile.TemporaryDirectory() as folder:
   path=Path(folder)/'feed.json'
   old={'id':'old','published':'2025-01-01','title':'Radar SLAM'}
   feed.main(path,lambda:[old]); first=json.loads(path.read_text(encoding='utf-8'))
   def fail(): raise TimeoutError('simulated API failure')
   feed.main(path,fail); fallback=json.loads(path.read_text(encoding='utf-8'))
   self.assertEqual(fallback['papers'],[old]);self.assertEqual(fallback['updated_at'],first['updated_at']);self.assertEqual(fallback['fetch_status'],'stale_fallback')
   feed.main(path,lambda:[]);self.assertEqual(json.loads(path.read_text(encoding='utf-8'))['papers'],[old])
   feed.main(path,lambda:[{'id':'new','published':'2026-01-01'},dict(old,title='updated')])
   result=json.loads(path.read_text(encoding='utf-8'));self.assertEqual(len(result['papers']),2);self.assertEqual(result['papers'][1]['title'],'updated')
 def test_classification(self):
  self.assertEqual(feed.classify('radar inertial odometry'),'Radar-IMU 融合')
  self.assertEqual(feed.classify('radar SLAM mapping'),'定位与建图')
 def test_slam_priority(self):
  self.assertEqual(feed.relevance('4D Radar SLAM','FMCW radar robot mapping'),'P0')
  self.assertEqual(feed.relevance('Radar odometry in adverse weather'),'P1')
  self.assertEqual(feed.relevance('mmWave radar indoor robot localization'),'P0')
  self.assertIsNone(feed.relevance('Synthetic aperture radar image segmentation','remote sensing mapping'))
  self.assertIsNone(feed.relevance('Wireless communication channel estimation with mmWave radar'))
  self.assertGreater(feed.rank_key({'title':'4D Radar SLAM','published':'2024'}),feed.rank_key({'title':'Radar odometry','published':'2026'}))
 def test_recent_false_positives(self):
  for title in ['FMCW-LIO: A Doppler LiDAR-Inertial Odometry','RaMOD: Moving-Object Detection from Raw mmWave Radar Cubes under Ego Motion','Spectral Transformer for Joint Multipath Parameter Estimation: Applications to mmWave Positioning and Radio SLAM','Do Spinning Radar Doppler Velocity Measurements Improve Vehicle Detection and Tracking?','Indoor 60 GHz Radio Channel Dataset Enabling Digital Twin Construction']:
   self.assertIsNone(feed.relevance(title,'Radar and mmWave SLAM are discussed in related work'))
  self.assertEqual(feed.relevance('DynaRC: Dynamics-Robust 4-D Radar Relocalization'),'P0')
  self.assertEqual(feed.relevance('RAMBA: 4D Radar Mapping by Bundle Adjustment'),'P0')
if __name__=='__main__': unittest.main()
