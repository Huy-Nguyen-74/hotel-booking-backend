import express from 'express';
import {
  getHotels,
  getAllCities,
  createHotel,
  updateHotel,
} from '../controllers/hotelController';

import { authenticateToken } from '../middleware/authenticateMiddleware';
import { authorizeRoles } from '../middleware/authorizeMiddleware';

const router = express.Router();

router.get('/', (req, res) => {
  res.send('Hotel SaaS Running!');
});

router.get('/allCities', getAllCities);
router.get('/hotels', getHotels);
router.post('/hotels', authenticateToken, authorizeRoles('admin'), createHotel);
router.patch('/hotels/:hotelId', authenticateToken, authorizeRoles('admin'), updateHotel);

export default router;
