"""Run with python tools/test_asia_cover.py."""
import unittest
import numpy as np
from build_asia import classify_cover, ocean_mask, slope_rasters, SURFACE_NAMES


class CoverTests(unittest.TestCase):
    def test_slope_rasters(self):
        flat = slope_rasters(np.zeros((8, 8), dtype=np.float32))
        np.testing.assert_array_equal(flat, 0)
        incline = slope_rasters(np.tile(np.arange(8, dtype=np.float32)*1000, (8, 1)))
        self.assertTrue(np.all(incline > 0))
        self.assertTrue(np.all(incline < 90))

    def test_surface_names(self):
        self.assertEqual(len(SURFACE_NAMES), 256)
        self.assertEqual(SURFACE_NAMES[151], '稀疏乔木')
        self.assertEqual(SURFACE_NAMES[220], '冰雪')

    def test_forest_and_bare_are_distinct(self):
        samples = np.array([
            [50, 202, 201, 220, 210, 100, 160, 170],
            [60, 202, 201, 220, 210, 100, 160, 170],
            [90, 202, 201, 220, 210, 100, 160, 170],
        ])
        np.testing.assert_array_equal(classify_cover(samples), [4, 6, 0, 0, 0, 0, 4, 4])

    def test_majority_required(self):
        samples = np.array([[50, 202, 50], [50, 201, 202],
                            [10, 201, 10], [10, 202, 202], [10, 202, 10]])
        np.testing.assert_array_equal(classify_cover(samples), [0, 6, 0])

    def test_general_bare_ground(self):
        samples = np.array([[200, 201, 220], [200, 201, 220], [202, 201, 220]])
        np.testing.assert_array_equal(classify_cover(samples), [6, 0, 0])

    def test_inland_depression_is_not_ocean(self):
        z = np.array([[-5, -4, 2, 2], [-3, 4, 4, 2],
                      [3, 4, -8, 3], [3, 4, 3, 3]])
        mask = ocean_mask(z)
        self.assertTrue(mask[1, 0])
        self.assertFalse(mask[2, 2])


if __name__ == '__main__':
    unittest.main()
