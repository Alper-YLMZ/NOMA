import unittest
import tempfile
from pathlib import Path
from services import Agenda


class CalendarTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name) / "test.sqlite3"
        self.rooms = ["Alpha", "Bravo"]
        self.a = Agenda(self.path, self.rooms)
        self.day = "2032-03-19"
        self.item = self.a.save(1, self.day, "13:15", "14:30")

    def test_intersections_and_boundaries(self):
        for start,end in [("13:00","13:16"),("13:15","14:30"),("12:45","15:00"),
                          ("14:29","15:00"),("13:25","13:35")]:
            with self.subTest(start=start,end=end),self.assertRaises(ValueError):
                self.a.save(1,self.day,start,end)
        self.a.save(1,self.day,"14:30","15:00")
        self.a.save(1,self.day,"13:00","13:15")
        self.a.save(2,self.day,"14:29","15:00")
        self.a.save(1,"2032-03-20","13:15","14:30")
        self.assertEqual(len(self.a.list(self.day,1)),3)

    def test_invalid_dates_hours_and_ids(self):
        for args in [(0,self.day,"03:00","05:00"),(55,self.day,"03:00","05:00"),
                     (1,"2032-02-31","15:00","16:00"),(1,self.day,"18:00","17:00"),
                     (1,self.day,"17:00","17:00"),(1,self.day,"10:95","11:30")]:
            with self.subTest(args=args),self.assertRaises(ValueError):
                self.a.save(*args)
        self.assertEqual(len(self.a.list()),1)

    def test_update_persistence_and_cancellation(self):
        self.a.save(1,self.day,"13:30","14:45","Bilan",self.item)
        other=self.a.save(1,self.day,"15:00","16:00")
        with self.assertRaises(ValueError):
            self.a.save(1,self.day,"14:30","15:10","Conflit",other)
        reopened=Agenda(self.path,self.rooms)
        self.assertEqual(reopened.read(self.item)["label"],"Bilan")
        self.assertEqual(reopened.read(other)["begins"],"15:00")
        reopened.cancel(self.item)
        self.assertEqual(len(reopened.list()),1)


if __name__ == "__main__":
    unittest.main()
