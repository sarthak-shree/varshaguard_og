import unittest
import numpy as np
try:
    from .gauge_study import features, samples, H
except ImportError:
    from gauge_study import features, samples, H

class TargetChecks(unittest.TestCase):
    def test_boundary_and_causality(self):
        t=np.arange(60)*H
        v=np.ones(60)
        x=features(t,v,24,2)
        v[49]=2
        self.assertEqual(samples(t,v,2)[0][0][-2],0)
        v[48]=2
        self.assertEqual(samples(t,v,2)[0][0][-2],48*H)
        self.assertEqual(features(t,v,24,2),x)
        self.assertIsNone(features(t,v,48,2))

    def test_unknown_is_not_negative(self):
        t=np.r_[0:30,39:55]*H
        self.assertFalse(any(r[0]==24*H for r in samples(t,np.ones(len(t)),2)[0]))

    def test_cluster(self):
        t=np.arange(160)*H
        v=np.ones(160)
        v[[25,28,110]]=2
        self.assertEqual(samples(t,v,2)[1],[25*H,110*H])

if __name__=="__main__":unittest.main()
